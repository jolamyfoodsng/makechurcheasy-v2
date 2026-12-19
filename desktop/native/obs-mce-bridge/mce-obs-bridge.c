/*
 * MakeChurchEasy OBS bridge
 *
 * Loads the built-in MakeChurchEazy dock into OBS (see mce-obs-dock.cpp) and
 * registers a hidden OBS input kind, "mce_bridge". The app lists OBS's input
 * kinds over obs-websocket to confirm this plugin was loaded.
 */

/* OBS 31 uses Microsoft's _udiv128 intrinsic in its Windows x64 headers.
 * clang-cl supports the same calling convention but does not declare that
 * intrinsic, so provide the equivalent operation for the Clang build only. */
#if defined(_WIN32) && defined(__clang__) && defined(_MSC_VER) && defined(_M_X64)
static inline unsigned __int64 mce_compat_udiv128(unsigned __int64 high,
									  unsigned __int64 low,
									  unsigned __int64 divisor,
									  unsigned __int64 *remainder)
{
	unsigned __int128 dividend = ((unsigned __int128)high << 64) | low;
	unsigned __int128 quotient = dividend / divisor;
	if (remainder)
		*remainder = (unsigned __int64)(dividend % divisor);
	return (unsigned __int64)quotient;
}

#define _udiv128 mce_compat_udiv128
#endif

#include <obs-frontend-api.h>
#include <obs-module.h>
#include <obs-source.h>

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>

#if defined(_WIN32)
#include <windows.h>
#elif defined(__APPLE__)
#include <mach-o/dyld.h>
#include <dlfcn.h>
#else
#include <dlfcn.h>
#endif

OBS_DECLARE_MODULE()

#define MCE_BRIDGE_SOURCE_ID "mce_bridge"

MODULE_EXPORT const char *obs_module_name(void)
{
	return "mce-obs-bridge";
}

MODULE_EXPORT const char *obs_module_description(void)
{
	return "MakeChurchEasy bridge: the built-in MakeChurchEazy dock";
}

MODULE_EXPORT const char *obs_module_author(void)
{
	return "MakeChurchEasy";
}

typedef void (*mce_register_source_fn)(const struct obs_source_info *info, size_t size);

struct mce_api {
	mce_register_source_fn register_source;
	bool resolved;
};

static struct mce_api mce;

/* mce-obs-dock.cpp hard-codes this event number; keep it in step with OBS. */
_Static_assert(OBS_FRONTEND_EVENT_SCRIPTING_SHUTDOWN == 36,
	       "Update MCE_FRONTEND_EVENT_SCRIPTING_SHUTDOWN in mce-obs-dock.cpp");
_Static_assert(OBS_FRONTEND_EVENT_FINISHED_LOADING == 26,
	       "Update MCE_FRONTEND_EVENT_FINISHED_LOADING in mce-obs-dock.cpp");

/* Adds the built-in MakeChurchEazy dock (mce-obs-dock.cpp). */
void mce_dock_register(void);

/* Also used by mce-obs-dock.cpp. */
void *mce_lookup_symbol(const char *name)
{
#if defined(_WIN32)
	HMODULE modules[4] = {
		GetModuleHandleW(NULL),
		GetModuleHandleW(L"obs.dll"),
		GetModuleHandleW(L"libobs.dll"),
		GetModuleHandleW(L"obs-frontend-api.dll"),
	};
	for (size_t i = 0; i < sizeof(modules) / sizeof(modules[0]); i++) {
		if (!modules[i])
			continue;
		FARPROC symbol = GetProcAddress(modules[i], name);
		if (symbol)
			return (void *)symbol;
	}
	return NULL;
#else
	void *symbol = dlsym(RTLD_DEFAULT, name);
	if (symbol)
		return symbol;

	/* OBS loads these libraries through its app rpath. Reusing a loaded handle
	 * keeps the bridge independent of the OBS installation path. */
	void *frontend = dlopen("obs-frontend-api.dylib", RTLD_LAZY | RTLD_NOLOAD);
	if (frontend) {
		symbol = dlsym(frontend, name);
		if (symbol)
			return symbol;
	}
	void *libobs = dlopen("libobs.framework/Versions/A/libobs", RTLD_LAZY | RTLD_NOLOAD);
	if (libobs) {
		symbol = dlsym(libobs, name);
		if (symbol)
			return symbol;
	}

#if defined(__APPLE__)
	/* Hardened macOS builds may not resolve OBS framework symbols through the
	 * default handle. Inspect the already-loaded images and ask dyld for the
	 * exact absolute path instead of guessing the OBS installation directory. */
	uint32_t image_count = _dyld_image_count();
	for (uint32_t i = 0; i < image_count; i++) {
		const char *image_name = _dyld_get_image_name(i);
		if (!image_name || (!strstr(image_name, "libobs") &&
					   !strstr(image_name, "obs-frontend-api")))
			continue;
		void *handle = dlopen(image_name, RTLD_LAZY | RTLD_NOLOAD);
		if (!handle)
			continue;
		symbol = dlsym(handle, name);
		if (symbol)
			return symbol;
	}
#endif
	return NULL;
#endif
}

static bool mce_resolve_api(void)
{
	if (mce.resolved)
		return true;

#define MCE_RESOLVE(field, type, symbol)                                                                      \
	do {                                                                                                         \
		mce.field = (type)mce_lookup_symbol(symbol);                                                              \
		if (!mce.field)                                                                                            \
			return false;                                                                                            \
	} while (0)

	MCE_RESOLVE(register_source, mce_register_source_fn, "obs_register_source_s");

#undef MCE_RESOLVE
	mce.resolved = true;
	return true;
}

static void mce_log(const char *message)
{
	if (!message)
		return;
	fprintf(stderr, "[MCE OBS Bridge] %s\n", message);
}

static const char *mce_bridge_get_name(void *type_data)
{
	(void)type_data;
	return "MakeChurchEasy Bridge";
}

static void *mce_bridge_create(obs_data_t *settings, obs_source_t *source)
{
	(void)settings;
	(void)source;
	return (void *)1;
}

static void mce_bridge_destroy(void *data)
{
	(void)data;
}

static struct obs_source_info mce_bridge_source = {
	.id = MCE_BRIDGE_SOURCE_ID,
	.type = OBS_SOURCE_TYPE_INPUT,
	.output_flags = OBS_SOURCE_DEPRECATED, /* hidden from OBS menus, but listed by obs-websocket */
	.get_name = mce_bridge_get_name,
	.create = mce_bridge_create,
	.destroy = mce_bridge_destroy,
};

bool obs_module_load(void)
{
	if (!mce_resolve_api()) {
		mce_log("Could not resolve OBS APIs; bridge will not load");
		return false;
	}
	mce.register_source(&mce_bridge_source, sizeof(mce_bridge_source));
	return true;
}

/* Runs after every module (including obs-browser) has loaded and before OBS
 * restores the saved dock layout. */
MODULE_EXPORT void obs_module_post_load(void)
{
	mce_dock_register();
}
