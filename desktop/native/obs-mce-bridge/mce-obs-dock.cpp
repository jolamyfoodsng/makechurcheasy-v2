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

#if defined(_WIN32)
#include <windows.h>
#endif
#include <stddef.h>
#include <stdio.h>
#include <stdlib.h>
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
	QWidget *content; /* the browser panel inside the dock; the dock owns it */
	QWidget *window; /* the QDockWidget OBS wraps around the browser; OBS owns it */
};

/* The app serves the Dock on a fixed loopback port so the link never changes.
 * Verse AI lives inside this Dock (top of the Bible tab), so there is one dock. */
static mce_dock mce_docks[] = {
	{"mce_makechurcheazy_dock", "MakeChurchEazy", "http://127.0.0.1:45678/dock?source=obs-plugin", false, nullptr, nullptr},
};

/* Matches enum obs_frontend_event in obs-frontend-api.h (36 in OBS 31 and later);
 * the bridge's C file checks this against the real header at compile time. */
#define MCE_FRONTEND_EVENT_SCRIPTING_SHUTDOWN 36
#define MCE_FRONTEND_EVENT_FINISHED_LOADING 26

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

typedef void (*blog_fn)(int level, const char *format, ...);

/* Writes to OBS's own log file (LOG_INFO = 300), and to stderr. */
static void mce_dock_log(const char *message, const char *title)
{
	fprintf(stderr, "[MCE OBS Bridge] %s%s%s\n", message, title ? ": " : "", title ? title : "");
	static blog_fn blog = (blog_fn)mce_lookup_symbol("blog");
	if (blog)
		blog(300, "[MCE OBS Bridge] %s%s%s", message, title ? ": " : "", title ? title : "");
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

static void mce_show_dock_if_requested(mce_dock &dock);
static void mce_close_dock_browser(mce_dock &dock);
static void mce_watch_qt_events(bool watch);

static void mce_on_frontend_event(int event, void *private_data)
{
	(void)private_data;
	if (event == MCE_FRONTEND_EVENT_FINISHED_LOADING) {
		mce_dock_log("OBS finished loading", nullptr);
		/* The saved layout has been restored by now, so this can't be undone by it. */
		for (mce_dock &dock : mce_docks) {
			if (dock.added)
				mce_show_dock_if_requested(dock);
		}
		return;
	}
	if (event != MCE_FRONTEND_EVENT_SCRIPTING_SHUTDOWN)
		return;
	/* Close the docks (and their browsers) before OBS shuts the browser down. OBS
	 * has already saved the dock layout by this point. */
	mce_watch_qt_events(false);
	for (mce_dock &dock : mce_docks) {
		if (dock.added && mce_remove_dock) {
			mce_close_dock_browser(dock);
			mce_remove_dock(dock.id);
		}
		dock.added = false;
		dock.window = nullptr;
	}
}

/* OBS adds plugin docks hidden and floating, and only the saved layout can show them. The
 * app's one-click setup writes plugin_config/mce-obs-bridge/show-dock; when that file is there
 * the dock is docked and shown once, then the file is removed so the user's own choice
 * (for example hiding it) is respected from then on. Everything is looked up at run time:
 * if a Qt symbol is missing the dock simply stays as OBS added it. */
static std::string mce_show_dock_marker_path(void)
{
#if defined(_WIN32)
	const char *base = getenv("APPDATA");
	if (!base)
		return "";
	return std::string(base) + "\\obs-studio\\plugin_config\\mce-obs-bridge\\show-dock";
#else
	const char *home = getenv("HOME");
	if (!home)
		return "";
	return std::string(home) + "/Library/Application Support/obs-studio/plugin_config/mce-obs-bridge/show-dock";
#endif
}

static void *mce_qt_symbol(const char *itanium_name, const char *msvc_name, bool core = false)
{
#if defined(_WIN32)
	(void)itanium_name;
	HMODULE module = GetModuleHandleW(core ? L"Qt6Core.dll" : L"Qt6Widgets.dll");
	return module ? (void *)GetProcAddress(module, msvc_name) : nullptr;
#else
	(void)msvc_name;
	(void)core;
	return mce_lookup_symbol(itanium_name);
#endif
}

typedef QWidget *(*window_fn)(const QWidget *self);
typedef void (*set_bool_fn)(QWidget *self, bool value);

/* Finds the dock OBS wrapped around the browser. parent() and parentWidget() are inline in Qt, so
 * they cannot be looked up; window() is exported. Only call this right after
 * obs_frontend_add_dock_by_id, while the dock is still a floating top-level window: once the saved
 * layout has docked it, window() is the OBS main window instead. */
static QWidget *mce_find_dock_window(QWidget *content)
{
	window_fn window_of = (window_fn)mce_qt_symbol("_ZNK7QWidget6windowEv", "?window@QWidget@@QEBAPEAV1@XZ");
	QWidget *window = window_of ? window_of(content) : nullptr;
	return window == content ? nullptr : window;
}

/* Gives the dock its own column on the left of the OBS window at a usable size. Just un-floating it
 * would put it wherever OBS last had it, often under other docks and squashed to its title bar. */
static void mce_place_dock_on_left(QWidget *dock)
{
	/* The memory layout of Qt 6's QList: owner (none here), first item, item count. */
	struct list_view {
		void *owner;
		const void *items;
		ptrdiff_t count;
	};
	typedef void *(*get_main_window_fn)(void);
	typedef void (*add_dock_widget_fn)(void *main_window, int area, QWidget *dock);
	typedef void (*resize_docks_fn)(void *main_window, const list_view &docks, const list_view &sizes,
					int orientation);
	const int left_area = 1, horizontal = 1, vertical = 2;

	get_main_window_fn get_main_window =
		(get_main_window_fn)mce_lookup_symbol("obs_frontend_get_main_window");
	add_dock_widget_fn add_dock_widget = (add_dock_widget_fn)mce_qt_symbol(
		"_ZN11QMainWindow13addDockWidgetEN2Qt14DockWidgetAreaEP11QDockWidget",
		"?addDockWidget@QMainWindow@@QEAAXW4DockWidgetArea@Qt@@PEAVQDockWidget@@@Z");
	resize_docks_fn resize_docks = (resize_docks_fn)mce_qt_symbol(
		"_ZN11QMainWindow11resizeDocksERK5QListIP11QDockWidgetERKS0_IiEN2Qt11OrientationE",
		"?resizeDocks@QMainWindow@@QEAAXAEBV?$QList@PEAVQDockWidget@@@@AEBV?$QList@H@@W4Orientation@Qt@@@Z");
	void *main_window = get_main_window ? get_main_window() : nullptr;
	if (!main_window || !add_dock_widget)
		return;
	add_dock_widget(main_window, left_area, dock);
	if (!resize_docks)
		return;
	QWidget *docks[] = {dock};
	const int width[] = {420}, height[] = {700};
	resize_docks(main_window, {nullptr, docks, 1}, {nullptr, width, 1}, horizontal);
	resize_docks(main_window, {nullptr, docks, 1}, {nullptr, height, 1}, vertical);
}

/* Docks the dock on the left and makes it visible. Returns true when it was done. */
static bool mce_show_dock(QWidget *dock)
{
	set_bool_fn set_visible = (set_bool_fn)mce_qt_symbol("_ZN7QWidget10setVisibleEb",
							     "?setVisible@QWidget@@UEAAX_N@Z");
	set_bool_fn set_floating = (set_bool_fn)mce_qt_symbol("_ZN11QDockWidget11setFloatingEb",
							      "?setFloating@QDockWidget@@QEAAX_N@Z");
	if (!dock || !set_visible) {
		mce_dock_log("Could not find the dock window to show it", nullptr);
		return false;
	}
	if (set_floating)
		set_floating(dock, false);
	set_visible(dock, true);
	mce_place_dock_on_left(dock);
	return true;
}

/* Deletes the browser panel while the dock around it still exists, the order OBS uses for its own
 * browser docks. Left to OBS, removing a floating dock destroys its window first, and closing the
 * browser then uses a window that is gone, which crashes OBS as it quits. */
static void mce_close_dock_browser(mce_dock &dock)
{
	typedef void (*delete_later_fn)(QWidget *self);
	typedef void (*send_posted_events_fn)(QWidget *receiver, int event_type);
	const int deferred_delete = 52; /* QEvent::DeferredDelete */

	delete_later_fn delete_later = (delete_later_fn)mce_qt_symbol("_ZN7QObject11deleteLaterEv",
								      "?deleteLater@QObject@@QEAAXXZ", true);
	send_posted_events_fn send_posted_events = (send_posted_events_fn)mce_qt_symbol(
		"_ZN16QCoreApplication16sendPostedEventsEP7QObjecti",
		"?sendPostedEvents@QCoreApplication@@SAXPEAVQObject@@H@Z", true);
	if (!dock.content || !delete_later || !send_posted_events)
		return;
	QWidget *content = dock.content;
	dock.content = nullptr;
	delete_later(content);
	send_posted_events(content, deferred_delete);
}

/* A floating dock's window goes away as soon as it is closed, which also happens when OBS quits
 * (macOS closes every window first). OBS then sends the browser panel a "dock closed" event so it
 * can be shut down in time, as OBS does for its own browser docks. The closed dock is left empty
 * and gets a new panel if it is shown again. Docked panels stay as they are.
 *
 * This is called for every Qt event, so anything else must return straight away. The event type is
 * the first field of QEvent, after its vtable pointer, in every Qt 6 release. */
static bool mce_on_qt_event(void **data)
{
	const unsigned short show = 17;               /* QEvent::Show */
	const unsigned short dock_closed = 1000 + 19; /* QEvent::User + QEvent::Close, from OBSDock */
	for (mce_dock &dock : mce_docks) {
		if (!dock.added || !dock.window)
			continue;
		bool to_content = dock.content && data[0] == (void *)dock.content;
		bool to_empty_dock = !dock.content && data[0] == (void *)dock.window;
		if (!to_content && !to_empty_dock)
			continue;

		unsigned short type = *(const unsigned short *)((const char *)data[1] + sizeof(void *));
		if (to_content && type == dock_closed && mce_find_dock_window(dock.content) == dock.window) {
			mce_close_dock_browser(dock);
			return !dock.content; /* the panel this was sent to is gone */
		}
		if (to_empty_dock && type == show) {
			typedef void (*set_widget_fn)(QWidget *dock, QWidget *content);
			set_widget_fn set_widget = (set_widget_fn)mce_qt_symbol(
				"_ZN11QDockWidget9setWidgetEP7QWidget",
				"?setWidget@QDockWidget@@QEAAXPEAVQWidget@@@Z");
			QWidget *fresh = set_widget ? (QWidget *)mce_cef->create_widget(nullptr, dock.url, nullptr)
						    : nullptr;
			if (fresh) {
				dock.content = fresh;
				set_widget(dock.window, fresh);
			}
		}
		return false;
	}
	return false;
}

/* QInternal::EventNotifyCallback */
static void mce_watch_qt_events(bool watch)
{
	typedef bool (*callback_fn)(int kind, bool (*callback)(void **));
	callback_fn change = watch
		? (callback_fn)mce_qt_symbol("_ZN9QInternal16registerCallbackENS_8CallbackEPFbPPvE",
					     "?registerCallback@QInternal@@SA_NW4Callback@1@P6A_NPEAPEAX@Z@Z", true)
		: (callback_fn)mce_qt_symbol("_ZN9QInternal18unregisterCallbackENS_8CallbackEPFbPPvE",
					     "?unregisterCallback@QInternal@@SA_NW4Callback@1@P6A_NPEAPEAX@Z@Z", true);
	if (change)
		change(0, mce_on_qt_event);
}

static void mce_show_dock_if_requested(mce_dock &dock)
{
	std::string marker = mce_show_dock_marker_path();
	if (marker.empty())
		return;
	FILE *file = fopen(marker.c_str(), "rb");
	if (!file)
		return;
	fclose(file);
	if (mce_show_dock(dock.window)) {
		remove(marker.c_str());
		mce_dock_log("Showed the dock", dock.title);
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
	dock.content = (QWidget *)widget;
	dock.window = mce_find_dock_window(dock.content);
	mce_dock_log("Added the dock", dock.title);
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

	/* Add the dock now, before OBS restores the saved layout. OBS only places docks that
	 * exist at that moment; one added later stays hidden and loses its saved position. */
	for (mce_dock &dock : mce_docks)
		mce_add_dock(add_dock, dock);
	mce_watch_qt_events(true);

	mce_registered = true;
	add_event_callback(mce_on_frontend_event, nullptr);
}
