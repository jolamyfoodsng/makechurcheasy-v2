/*
 * MakeChurchEasy OBS bridge: built-in dock
 *
 * Adds "MakeChurchEazy" to OBS's Docks menu without the
 * user creating Custom Browser Docks. It uses the same browser panel OBS uses for Custom Browser Docks
 * (obs-browser's QCef) and registers it with obs_frontend_add_dock_by_id.
 *
 * Every OBS function is looked up at runtime like the rest of the bridge, so the
 * plugin still builds from OBS's headers alone: no Qt SDK and no link step
 * against OBS. QWidget is only ever handled as an opaque pointer.
 *
 * Timing: the dock is added from obs_module_post_load, which OBS runs after every
 * module (including obs-browser) has loaded and before it restores the saved
 * dock layout, so OBS remembers where the user put each dock and whether it is
 * shown. The docks are removed at OBS_FRONTEND_EVENT_SCRIPTING_SHUTDOWN, the same point
 * OBS closes its own browser docks, while the browser is still running.
 */

#include <stdio.h>
#include <string>

extern "C" void *mce_lookup_symbol(const char *name);

/* ------------------------------------------------------------------------- */
/* Opaque types. Only pointers to these are passed around.                   */

class QWidget;
class QObject;
class QCefWidget;
struct QCefCookieManager;
template<typename T> class BPtr;
struct obs_module;
typedef struct obs_module obs_module_t;

/* Mirror of obs-browser's QCef interface (panel/browser-panel.hpp). The order
 * and signatures of the virtual functions must match exactly: the compiler
 * builds the same vtable from the same declarations. The interface has not
 * changed from OBS 28 through OBS 31+. */
struct QCef {
	virtual ~QCef() {}
	virtual bool init_browser(void) = 0;
	virtual bool initialized(void) = 0;
	virtual bool wait_for_browser_init(void) = 0;
	virtual QCefWidget *create_widget(QWidget *parent, const std::string &url,
					  QCefCookieManager *cookie_manager = nullptr) = 0;
	virtual QCefCookieManager *create_cookie_manager(const std::string &storage_path,
							 bool persist_session_cookies = false) = 0;
	virtual BPtr<char> get_cookie_path(const std::string &storage_path) = 0;
	virtual void add_popup_whitelist_url(const std::string &url, QObject *obj) = 0;
	virtual void add_force_popup_url(const std::string &url, QObject *obj) = 0;
};

/* ------------------------------------------------------------------------- */

struct mce_dock {
	const char *id;
	const char *title;
	const char *url;
	bool added;
};

/* The app serves the Dock on a fixed loopback port so the link never changes.
 * Verse AI lives inside this Dock (top of the Bible tab), so there is one dock. */
static mce_dock mce_docks[] = {
	{"mce_makechurcheazy_dock", "MakeChurchEazy", "http://127.0.0.1:45678/dock?source=obs-plugin", false},
};

/* Matches enum obs_frontend_event in obs-frontend-api.h (36 in OBS 31 and later);
 * the bridge's C file checks this against the real header at compile time. */
#define MCE_FRONTEND_EVENT_SCRIPTING_SHUTDOWN 36

typedef obs_module_t *(*get_module_fn)(const char *name);
typedef void *(*get_module_lib_fn)(obs_module_t *module);
typedef void *(*os_dlsym_fn)(void *module, const char *func);
typedef QCef *(*create_qcef_fn)(void);
typedef bool (*add_dock_by_id_fn)(const char *id, const char *title, void *widget);
typedef void (*remove_dock_fn)(const char *id);
typedef void (*frontend_event_cb)(int event, void *private_data);
typedef void (*add_event_callback_fn)(frontend_event_cb callback, void *private_data);

static QCef *mce_cef = nullptr;
static bool mce_registered = false;
static remove_dock_fn mce_remove_dock = nullptr;

static void mce_dock_log(const char *message, const char *title)
{
	fprintf(stderr, "[MCE OBS Bridge] %s%s%s\n", message, title ? ": " : "", title ? title : "");
}

static QCef *mce_create_qcef(void)
{
	get_module_fn get_module = (get_module_fn)mce_lookup_symbol("obs_get_module");
	get_module_lib_fn get_module_lib = (get_module_lib_fn)mce_lookup_symbol("obs_get_module_lib");
	os_dlsym_fn dlsym_fn = (os_dlsym_fn)mce_lookup_symbol("os_dlsym");
	if (!get_module || !get_module_lib || !dlsym_fn)
		return nullptr;

	obs_module_t *browser = get_module("obs-browser");
	if (!browser)
		return nullptr;
	void *lib = get_module_lib(browser);
	if (!lib)
		return nullptr;
	create_qcef_fn create_qcef = (create_qcef_fn)dlsym_fn(lib, "obs_browser_create_qcef");
	return create_qcef ? create_qcef() : nullptr;
}

static void mce_on_frontend_event(int event, void *private_data)
{
	(void)private_data;
	if (event != MCE_FRONTEND_EVENT_SCRIPTING_SHUTDOWN)
		return;
	/* Close the docks (and their browsers) before OBS shuts the browser down. OBS
	 * has already saved the dock layout by this point. */
	for (mce_dock &dock : mce_docks) {
		if (dock.added && mce_remove_dock)
			mce_remove_dock(dock.id);
		dock.added = false;
	}
}

static void mce_add_dock(add_dock_by_id_fn add_dock, mce_dock &dock)
{
	QCefWidget *widget = mce_cef->create_widget(nullptr, dock.url, nullptr);
	if (!widget) {
		mce_dock_log("Could not create the dock browser", dock.title);
		return;
	}

	/* QCefWidget derives only from QWidget, so its address is the QWidget's. */
	if (!add_dock(dock.id, dock.title, (void *)widget)) {
		/* The id is already taken (e.g. a second copy of the bridge). OBS did not
		 * take ownership, and without Qt we can't delete the widget here; it stays
		 * hidden and is cleaned up with the app. */
		mce_dock_log("Dock id already in use; skipping", dock.title);
		return;
	}
	dock.added = true;
}

extern "C" void mce_dock_register(void)
{
	if (mce_registered)
		return;

	add_dock_by_id_fn add_dock = (add_dock_by_id_fn)mce_lookup_symbol("obs_frontend_add_dock_by_id");
	mce_remove_dock = (remove_dock_fn)mce_lookup_symbol("obs_frontend_remove_dock");
	add_event_callback_fn add_event_callback =
		(add_event_callback_fn)mce_lookup_symbol("obs_frontend_add_event_callback");
	if (!add_dock || !mce_remove_dock || !add_event_callback) {
		mce_dock_log("This OBS version can't add plugin docks; skipping the MakeChurchEazy docks", nullptr);
		return;
	}

	if (!mce_cef)
		mce_cef = mce_create_qcef();
	if (!mce_cef) {
		mce_dock_log("OBS browser is unavailable; skipping the MakeChurchEazy docks", nullptr);
		return;
	}

	for (mce_dock &dock : mce_docks)
		mce_add_dock(add_dock, dock);

	mce_registered = true;
	add_event_callback(mce_on_frontend_event, nullptr);
}
