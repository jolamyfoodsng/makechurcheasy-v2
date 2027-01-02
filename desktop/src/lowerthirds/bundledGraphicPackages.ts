/**
 * bundledGraphicPackages.ts — broadcast graphics that ship inside the app.
 *
 * Same "mce-graphic@1" format as graphics published from Admin → Broadcast Graphics,
 * so they render with public/kinetic/mce-graphic-packages.js (offline, in OBS, the
 * Dock and previews). They use the app's bundled fonts (Montserrat, Arimo).
 * Defaults are placeholder text only — never a real church's details.
 *
 * Admin can still pause, hide or limit them: the catalog entry for the same id wins,
 * and publishing a package with the same id replaces the bundled version.
 * After editing this list, run desktop/scripts/export-broadcast-graphics-builtins.cjs.
 */
import type { GraphicPackage } from "./graphicPackages";

export const BUNDLED_GRAPHIC_PACKAGES: GraphicPackage[] = [
  {
    "format": "mce-graphic@1",
    "id": "prayer-bar",
    "version": 1,
    "name": "Prayer Bar",
    "category": "service",
    "description": "Wide colour bar for a prayer, declaration or confession, with a small label tab. The bar sweeps in, the tab drops onto it, the label spaces out and the words rise in line by line",
    "color": "#d32f2f",
    "hold": 0,
    "placement": {
      "x": 110,
      "y": 60,
      "scale": 1
    },
    "fields": [
      {
        "key": "label",
        "label": "Label",
        "type": "text",
        "default": "PRAYER"
      },
      {
        "key": "text",
        "label": "Prayer text (wraps on its own; press Enter for a new line)",
        "type": "text",
        "default": "Your prayer point goes here",
        "multiline": true
      },
      {
        "key": "align",
        "label": "Text alignment",
        "type": "select",
        "default": "center",
        "options": [
          {
            "value": "center",
            "label": "Centre"
          },
          {
            "value": "left",
            "label": "Left"
          }
        ]
      },
      {
        "key": "size",
        "label": "Text size",
        "type": "select",
        "default": "m",
        "options": [
          {
            "value": "s",
            "label": "Small"
          },
          {
            "value": "m",
            "label": "Medium"
          },
          {
            "value": "l",
            "label": "Large"
          }
        ]
      },
      {
        "key": "bar",
        "label": "Bar colour",
        "type": "color",
        "default": "#d32f2f",
        "shades": true
      },
      {
        "key": "t",
        "label": "Text colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "tab",
        "label": "Label tab colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "tabt",
        "label": "Label text colour",
        "type": "color",
        "default": "#1a1a1a"
      }
    ],
    "animation": {
      "in": [
        [
          ".pr-bar",
          "wipeL",
          0,
          {
            "d": 0.7
          }
        ],
        [
          ".pr-tab",
          "maskDown",
          0.45,
          {
            "d": 0.45
          }
        ],
        {
          "sel": ".pr-label",
          "from": {
            "letterSpacing": "0.02em",
            "opacity": 0
          },
          "to": {
            "letterSpacing": "0.3em",
            "opacity": 1
          },
          "at": 0.6,
          "d": 0.6,
          "e": "power3.out"
        },
        [
          ".pr-text",
          "up",
          0.55,
          {
            "d": 0.6
          }
        ]
      ],
      "out": [
        {
          "sel": ".pr-text",
          "to": {
            "y": -18,
            "opacity": 0
          },
          "at": 0,
          "d": 0.3,
          "e": "power2.in"
        },
        {
          "sel": ".pr-label",
          "to": {
            "opacity": 0
          },
          "at": 0,
          "d": 0.2
        },
        {
          "sel": ".pr-tab",
          "to": {
            "yPercent": 100,
            "opacity": 0
          },
          "at": 0.1,
          "d": 0.3,
          "e": "power2.in"
        },
        {
          "sel": ".pr-bar",
          "to": {
            "clipPath": "inset(0% 0% 0% 100%)"
          },
          "at": 0.25,
          "d": 0.55,
          "e": "power3.inOut"
        }
      ],
      "ambient": [
        {
          "sel": ".pr-shine",
          "from": {
            "xPercent": -150
          },
          "to": {
            "xPercent": 900
          },
          "d": 1.8,
          "e": "power2.inOut",
          "repeat": -1,
          "repeatDelay": 5
        }
      ]
    },
    "css": ".pr{position:relative;width:1700px;padding-top:58px}\n.pr-tab{position:absolute;left:0;top:0;height:58px;display:flex;align-items:center;padding:0 34px 0 30px;background:var(--tab);overflow:hidden;box-shadow:0 -4px 14px rgba(0,0,0,.12)}\n.pr-label{font:600 28px/1 Montserrat,Arial,sans-serif;color:var(--tabt);letter-spacing:.3em;white-space:nowrap}\n.pr-bar{position:relative;overflow:hidden;min-height:150px;display:flex;align-items:center;padding:26px 64px;background:linear-gradient(180deg,var(--bar) 0%,var(--bar) 78%,var(--bar-d) 140%);box-shadow:0 12px 30px rgba(0,0,0,.35)}\n.pr-shine{position:absolute;top:0;bottom:0;left:0;width:10%;background:linear-gradient(100deg,transparent,rgba(255,255,255,.18),transparent);transform:translateX(-150%)}\n.pr-text{position:relative;width:100%;font:700 32px/1.38 Montserrat,Arial,sans-serif;color:var(--t);text-align:center;white-space:normal;text-shadow:0 2px 3px rgba(0,0,0,.25)}\n.pr-al-left .pr-text{text-align:left}\n.pr-sz-s .pr-text{font:700 27px/1.38 Montserrat,Arial,sans-serif}\n.pr-sz-l .pr-text{font:700 38px/1.34 Montserrat,Arial,sans-serif}",
    "html": "<div class=\"pr pr-al-{{align}} pr-sz-{{size}}\">\n  <div class=\"pr-bar\"><i class=\"pr-shine\"></i><div class=\"pr-text\">{{text|br}}</div></div>\n  {{#label}}<div class=\"pr-tab\"><span class=\"pr-label\">{{label}}</span></div>{{/label}}\n</div>"
  },
  {
    "format": "mce-graphic@1",
    "id": "website-bar",
    "version": 1,
    "name": "Website Bar",
    "category": "announcements",
    "description": "Two-tier bar that sends viewers to your website: a light caption strip above a bold address bar with a globe-and-pointer icon. The bar wipes in, the caption slides across, the icon spins in and the address rises",
    "color": "#3d0b10",
    "hold": 10,
    "placement": {
      "x": 110,
      "y": 70,
      "scale": 1
    },
    "fields": [
      {
        "key": "caption",
        "label": "Caption",
        "type": "text",
        "default": "Visit our website for more information"
      },
      {
        "key": "website",
        "label": "Website address",
        "type": "text",
        "default": "yourchurch.org"
      },
      {
        "key": "icon",
        "label": "Globe icon",
        "type": "select",
        "default": "show",
        "options": [
          {
            "value": "show",
            "label": "Show"
          },
          {
            "value": "hide",
            "label": "Hide"
          }
        ]
      },
      {
        "key": "bar",
        "label": "Address bar colour",
        "type": "color",
        "default": "#3d0b10",
        "shades": true
      },
      {
        "key": "t",
        "label": "Address text colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "strip",
        "label": "Caption strip colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "stript",
        "label": "Caption text colour",
        "type": "color",
        "default": "#1a1a1a"
      },
      {
        "key": "ic",
        "label": "Icon colour",
        "type": "color",
        "default": "#e9e4e4"
      }
    ],
    "animation": {
      "in": [
        [
          ".wb-bar",
          "wipeL",
          0,
          {
            "d": 0.7
          }
        ],
        [
          ".wb-strip",
          "wipeL",
          0.25,
          {
            "d": 0.6
          }
        ],
        [
          ".wb-cap",
          "left",
          0.55,
          {
            "d": 0.5
          }
        ],
        [
          ".wb-icon",
          "spin",
          0.5,
          {
            "d": 0.7
          }
        ],
        [
          ".wb-url",
          "maskUp",
          0.6,
          {
            "d": 0.55
          }
        ]
      ],
      "out": [
        {
          "sel": ".wb-url",
          "to": {
            "yPercent": -100,
            "opacity": 0
          },
          "at": 0,
          "d": 0.3,
          "e": "power2.in"
        },
        {
          "sel": ".wb-cap",
          "to": {
            "x": 40,
            "opacity": 0
          },
          "at": 0,
          "d": 0.25,
          "e": "power2.in"
        },
        {
          "sel": ".wb-icon",
          "to": {
            "scale": 0,
            "rotation": 120,
            "opacity": 0,
            "transformOrigin": "50% 50%"
          },
          "at": 0.05,
          "d": 0.3,
          "e": "back.in(2)"
        },
        {
          "sel": ".wb-strip",
          "to": {
            "clipPath": "inset(0% 0% 0% 100%)"
          },
          "at": 0.15,
          "d": 0.4,
          "e": "power3.in"
        },
        {
          "sel": ".wb-bar",
          "to": {
            "clipPath": "inset(0% 0% 0% 100%)"
          },
          "at": 0.3,
          "d": 0.55,
          "e": "power3.inOut"
        }
      ],
      "ambient": [
        {
          "sel": ".wb-shine",
          "from": {
            "xPercent": -150
          },
          "to": {
            "xPercent": 900
          },
          "d": 1.6,
          "e": "power2.inOut",
          "repeat": -1,
          "repeatDelay": 4
        },
        {
          "sel": ".wb-cursor",
          "to": {
            "x": -4,
            "y": -4
          },
          "d": 0.6,
          "yoyo": true,
          "repeatDelay": 2.2
        }
      ]
    },
    "css": ".wb{position:relative;width:max-content;min-width:1000px;max-width:1720px}\n.wb-strip{position:relative;height:66px;display:flex;align-items:center;padding:0 34px;background:var(--strip);box-shadow:0 6px 18px rgba(0,0,0,.18)}\n.wb-cap{font:600 34px/1 Montserrat,Arial,sans-serif;color:var(--stript);white-space:nowrap}\n.wb-bar{position:relative;overflow:hidden;height:150px;display:flex;align-items:center;gap:30px;padding:0 64px 0 40px;background:linear-gradient(180deg,var(--bar) 0%,var(--bar) 70%,var(--bar-d) 130%);box-shadow:0 14px 34px rgba(0,0,0,.4)}\n.wb-shine{position:absolute;top:0;bottom:0;left:0;width:10%;background:linear-gradient(100deg,transparent,rgba(255,255,255,.14),transparent);transform:translateX(-150%)}\n.wb-icon{position:relative;flex:0 0 auto;width:104px;height:104px;color:var(--ic)}\n.wb-icon svg{display:block;width:100%;height:100%;overflow:visible}\n.wb-icon-hide .wb-icon{display:none}\n.wb-url{position:relative;font:800 88px/1 Montserrat,Arial,sans-serif;color:var(--t);letter-spacing:-0.01em;white-space:nowrap;padding-bottom:6px}",
    "html": "<div class=\"wb wb-icon-{{icon}}\">\n  {{#caption}}<div class=\"wb-strip\"><div class=\"wb-cap\">{{caption}}</div></div>{{/caption}}\n  <div class=\"wb-bar\"><i class=\"wb-shine\"></i>\n    <div class=\"wb-icon\"><svg viewBox=\"0 0 100 100\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"7\" stroke-linecap=\"round\" stroke-linejoin=\"round\">\n      <circle cx=\"44\" cy=\"44\" r=\"36\"/>\n      <path d=\"M8 44h72M44 8c-12 11-12 61 0 72M44 8c12 11 12 61 0 72M14 26h60M14 62h40\"/>\n      <g class=\"wb-cursor\"><path d=\"M54 52l42 18-18 6-6 18z\" fill=\"currentColor\" stroke=\"var(--bar)\" stroke-width=\"5\"/></g>\n    </svg></div>\n    <div class=\"wb-url\">{{website}}</div>\n  </div>\n</div>"
  },
  {
    "format": "mce-graphic@1",
    "id": "live-social-bar",
    "version": 1,
    "name": "Live Social Bar",
    "category": "social",
    "description": "Gradient title bar with a logo tab, a LIVE badge and three social handles. The bar wipes in, the logo drops, LIVE flashes, the titles rise and the socials slide along the bottom strip",
    "color": "#7a2cf5",
    "hold": 10,
    "placement": {
      "x": 110,
      "y": 70,
      "scale": 1
    },
    "fields": [
      {
        "key": "logo",
        "label": "Logo (leave empty to show the logo text)",
        "type": "image",
        "default": ""
      },
      {
        "key": "logotext",
        "label": "Logo text",
        "type": "text",
        "default": "LOGO HERE"
      },
      {
        "key": "live",
        "label": "Badge",
        "type": "text",
        "default": "LIVE"
      },
      {
        "key": "title",
        "label": "Title",
        "type": "text",
        "default": "YOUR TITLE GOES HERE"
      },
      {
        "key": "subtitle",
        "label": "Additional text",
        "type": "text",
        "default": "ADDITIONAL TEXT HERE"
      },
      {
        "key": "s1",
        "label": "Social 1",
        "type": "select",
        "default": "facebook",
        "options": [
          {
            "value": "facebook",
            "label": "Facebook"
          },
          {
            "value": "instagram",
            "label": "Instagram"
          },
          {
            "value": "youtube",
            "label": "YouTube"
          },
          {
            "value": "x",
            "label": "X / Twitter"
          },
          {
            "value": "tiktok",
            "label": "TikTok"
          },
          {
            "value": "whatsapp",
            "label": "WhatsApp"
          },
          {
            "value": "telegram",
            "label": "Telegram"
          },
          {
            "value": "threads",
            "label": "Threads"
          },
          {
            "value": "twitch",
            "label": "Twitch"
          }
        ]
      },
      {
        "key": "h1",
        "label": "Social 1 handle",
        "type": "text",
        "default": "your social media here"
      },
      {
        "key": "s2",
        "label": "Social 2",
        "type": "select",
        "default": "x",
        "options": [
          {
            "value": "facebook",
            "label": "Facebook"
          },
          {
            "value": "instagram",
            "label": "Instagram"
          },
          {
            "value": "youtube",
            "label": "YouTube"
          },
          {
            "value": "x",
            "label": "X / Twitter"
          },
          {
            "value": "tiktok",
            "label": "TikTok"
          },
          {
            "value": "whatsapp",
            "label": "WhatsApp"
          },
          {
            "value": "telegram",
            "label": "Telegram"
          },
          {
            "value": "threads",
            "label": "Threads"
          },
          {
            "value": "twitch",
            "label": "Twitch"
          }
        ]
      },
      {
        "key": "h2",
        "label": "Social 2 handle",
        "type": "text",
        "default": "your social media here"
      },
      {
        "key": "s3",
        "label": "Social 3",
        "type": "select",
        "default": "instagram",
        "options": [
          {
            "value": "facebook",
            "label": "Facebook"
          },
          {
            "value": "instagram",
            "label": "Instagram"
          },
          {
            "value": "youtube",
            "label": "YouTube"
          },
          {
            "value": "x",
            "label": "X / Twitter"
          },
          {
            "value": "tiktok",
            "label": "TikTok"
          },
          {
            "value": "whatsapp",
            "label": "WhatsApp"
          },
          {
            "value": "telegram",
            "label": "Telegram"
          },
          {
            "value": "threads",
            "label": "Threads"
          },
          {
            "value": "twitch",
            "label": "Twitch"
          }
        ]
      },
      {
        "key": "h3",
        "label": "Social 3 handle",
        "type": "text",
        "default": "your social media here"
      },
      {
        "key": "a",
        "label": "Gradient start",
        "type": "color",
        "default": "#7a2cf5"
      },
      {
        "key": "b",
        "label": "Gradient end",
        "type": "color",
        "default": "#f0641e"
      },
      {
        "key": "c",
        "label": "Badge colour",
        "type": "color",
        "default": "#4b1cf2",
        "shades": true
      },
      {
        "key": "t",
        "label": "Text colour",
        "type": "color",
        "default": "#ffffff"
      }
    ],
    "animation": {
      "in": [
        [
          ".ls-edge",
          "growY",
          0,
          {
            "d": 0.45
          }
        ],
        [
          ".ls-bar",
          "wipeL",
          0.05,
          {
            "d": 0.8
          }
        ],
        [
          ".ls-logo",
          "maskDown",
          0.35,
          {
            "d": 0.5
          }
        ],
        [
          ".ls-live",
          "wipeL",
          0.55,
          {
            "d": 0.45
          }
        ],
        [
          ".ls-live span",
          "pop",
          0.85,
          {
            "d": 0.45
          }
        ],
        [
          ".ls-title",
          "maskUp",
          0.55,
          {
            "d": 0.55
          }
        ],
        [
          ".ls-sub",
          "maskUp",
          0.72,
          {
            "d": 0.5
          }
        ],
        [
          ".ls-strip",
          "growX",
          0.6,
          {
            "d": 0.7
          }
        ],
        [
          ".ls-s",
          "up",
          0.95,
          {
            "d": 0.45,
            "s": 0.12
          }
        ]
      ],
      "out": [
        {
          "sel": ".ls-s",
          "to": {
            "y": 24,
            "opacity": 0
          },
          "at": 0,
          "d": 0.25,
          "e": "power2.in",
          "s": 0.06
        },
        {
          "sel": ".ls-strip",
          "to": {
            "scaleX": 0,
            "transformOrigin": "100% 50%"
          },
          "at": 0.15,
          "d": 0.4,
          "e": "power3.in"
        },
        {
          "sel": ".ls-sub",
          "to": {
            "yPercent": -100,
            "opacity": 0
          },
          "at": 0.05,
          "d": 0.3,
          "e": "power2.in"
        },
        {
          "sel": ".ls-title",
          "to": {
            "yPercent": -100,
            "opacity": 0
          },
          "at": 0.12,
          "d": 0.3,
          "e": "power2.in"
        },
        {
          "sel": ".ls-live",
          "to": {
            "clipPath": "inset(0% 100% 0% 0%)"
          },
          "at": 0.15,
          "d": 0.35,
          "e": "power3.in"
        },
        {
          "sel": ".ls-logo",
          "to": {
            "yPercent": -60,
            "opacity": 0
          },
          "at": 0.25,
          "d": 0.3,
          "e": "power2.in"
        },
        {
          "sel": ".ls-bar",
          "to": {
            "clipPath": "inset(0% 0% 0% 100%)"
          },
          "at": 0.35,
          "d": 0.55,
          "e": "power3.inOut"
        },
        {
          "sel": ".ls-edge",
          "to": {
            "scaleY": 0,
            "transformOrigin": "50% 50%"
          },
          "at": 0.6,
          "d": 0.3,
          "e": "power2.in"
        }
      ],
      "ambient": [
        {
          "sel": ".ls-shine",
          "from": {
            "xPercent": -150
          },
          "to": {
            "xPercent": 700
          },
          "d": 1.6,
          "e": "power2.inOut",
          "repeat": -1,
          "repeatDelay": 3.5
        },
        {
          "sel": ".ls-live span",
          "to": {
            "opacity": 0.55
          },
          "d": 0.9,
          "yoyo": true
        }
      ]
    },
    "css": ".ls{position:relative;width:1500px;height:236px}\n.ls-edge{position:absolute;left:0;top:22px;width:46px;height:206px;border-radius:14px 0 0 14px;background:linear-gradient(90deg,#ffffff 0%,#dcdfe6 70%,#b9bdc8 100%);box-shadow:0 8px 24px rgba(0,0,0,.25)}\n.ls-bar{position:absolute;left:44px;top:22px;width:1456px;height:152px;border-radius:0 26px 0 0;overflow:hidden;background:linear-gradient(90deg,var(--a) 0%,var(--a) 22%,var(--b) 100%);box-shadow:0 12px 32px rgba(0,0,0,.35)}\n.ls-bar:after{content:\"\";position:absolute;inset:0 0 50% 0;background:linear-gradient(180deg,rgba(255,255,255,.16),rgba(255,255,255,0))}\n.ls-shine{position:absolute;top:0;bottom:0;left:0;width:14%;background:linear-gradient(100deg,transparent,rgba(255,255,255,.38),transparent);transform:translateX(-150%)}\n.ls-text{position:absolute;left:440px;right:40px;top:22px;height:152px;display:flex;flex-direction:column;align-items:center;justify-content:center;overflow:hidden}\n.ls-title{font:800 64px/1 Montserrat,sans-serif;color:var(--t);letter-spacing:.005em;text-shadow:0 3px 8px rgba(0,0,0,.25);white-space:nowrap}\n.ls-sub{margin-top:10px;font:700 38px/1 Montserrat,sans-serif;color:var(--t);white-space:nowrap}\n.ls-logo{position:absolute;left:44px;top:0;width:376px;height:92px;display:flex;align-items:center;justify-content:center;padding:10px 22px;border-radius:16px 16px 0 0;background:linear-gradient(180deg,#2a2a2e 0%,#0b0b0d 100%);box-shadow:0 6px 18px rgba(0,0,0,.35)}\n.ls-logo .pkg-img{max-height:72px}\n.ls-logo .pkg-fallback{font:800 46px/1 Montserrat,sans-serif;color:#fff;white-space:nowrap}\n.ls-live{position:absolute;left:44px;top:92px;width:376px;height:82px;display:flex;align-items:center;justify-content:center;background:linear-gradient(90deg,var(--c-d) 0%,var(--c) 45%,var(--c-l) 100%)}\n.ls-live span{display:block;font:600 60px/1 Montserrat,sans-serif;color:#fff;letter-spacing:.32em;margin-right:-.32em}\n.ls-strip{position:absolute;left:44px;top:174px;width:1456px;height:58px;background:linear-gradient(180deg,#1c1c1f 0%,#050506 100%);box-shadow:0 10px 24px rgba(0,0,0,.35)}\n.ls-socials{position:absolute;left:44px;top:174px;width:1456px;height:58px;display:flex;align-items:center;justify-content:space-around;padding:0 40px}\n.ls-s{display:flex;align-items:center;gap:14px;font:500 27px/1 Montserrat,sans-serif;color:#fff;white-space:nowrap}\n.ls-s .ic{width:30px;height:30px;color:#fff}",
    "html": "<div class=\"ls\">\n  <div class=\"ls-edge\"></div>\n  <div class=\"ls-bar\"><i class=\"ls-shine\"></i></div>\n  <div class=\"ls-text\">\n    <div class=\"ls-title\">{{title}}</div>\n    {{#subtitle}}<div class=\"ls-sub\">{{subtitle}}</div>{{/subtitle}}\n  </div>\n  <div class=\"ls-strip\"></div>\n  <div class=\"ls-socials\">\n    {{#h1}}<div class=\"ls-s\">{{brands:s1}}<span>{{h1}}</span></div>{{/h1}}\n    {{#h2}}<div class=\"ls-s\">{{brands:s2}}<span>{{h2}}</span></div>{{/h2}}\n    {{#h3}}<div class=\"ls-s\">{{brands:s3}}<span>{{h3}}</span></div>{{/h3}}\n  </div>\n  <div class=\"ls-logo\">{{image:logo|logotext}}</div>\n  <div class=\"ls-live\"><span>{{live}}</span></div>\n</div>"
  },
  {
    "format": "mce-graphic@1",
    "id": "arrow-logo-bar",
    "version": 1,
    "name": "Arrow Logo Bar",
    "category": "branding",
    "description": "Chevron logo block with a gradient arrow bar, social icons and a website strip. The logo punches in, the arrow bar sweeps right, the titles stretch in, the icons pop and the website strip slides out underneath",
    "color": "#f0641e",
    "hold": 10,
    "placement": {
      "x": 110,
      "y": 70,
      "scale": 1
    },
    "fields": [
      {
        "key": "logo",
        "label": "Logo (leave empty to show the logo text)",
        "type": "image",
        "default": ""
      },
      {
        "key": "logotext",
        "label": "Logo text (use | for a new line)",
        "type": "text",
        "default": "LOGO|HERE"
      },
      {
        "key": "title",
        "label": "Title",
        "type": "text",
        "default": "YOUR TITLE GOES HERE"
      },
      {
        "key": "subtitle",
        "label": "Additional text",
        "type": "text",
        "default": "ADDITIONAL TEXT HERE"
      },
      {
        "key": "socials",
        "label": "Social icons",
        "type": "list",
        "options": "brands",
        "default": "facebook,x,instagram"
      },
      {
        "key": "handle",
        "label": "Social handle",
        "type": "text",
        "default": "your social media here"
      },
      {
        "key": "website",
        "label": "Website strip",
        "type": "text",
        "default": "for more updates www.yourwebsite.com"
      },
      {
        "key": "a",
        "label": "Gradient start",
        "type": "color",
        "default": "#7a2cf5"
      },
      {
        "key": "b",
        "label": "Gradient end",
        "type": "color",
        "default": "#f0641e"
      },
      {
        "key": "t",
        "label": "Text colour",
        "type": "color",
        "default": "#ffffff"
      }
    ],
    "animation": {
      "in": [
        [
          ".al-logo",
          "left",
          0,
          {
            "d": 0.55
          }
        ],
        [
          ".al-bar",
          "wipeL",
          0.2,
          {
            "d": 0.85
          }
        ],
        [
          ".al-title",
          "stretch",
          0.75,
          {
            "d": 0.5
          }
        ],
        [
          ".al-sub",
          "maskUp",
          0.95,
          {
            "d": 0.45
          }
        ],
        [
          ".al-icons .ic",
          "pop",
          1,
          {
            "d": 0.45,
            "s": 0.1
          }
        ],
        [
          ".al-handle",
          "fade",
          1.3,
          {
            "d": 0.4
          }
        ],
        [
          ".al-web",
          "wipeL",
          0.85,
          {
            "d": 0.6
          }
        ],
        [
          ".al-webtext",
          "left",
          1.15,
          {
            "d": 0.45
          }
        ]
      ],
      "out": [
        {
          "sel": ".al-webtext",
          "to": {
            "opacity": 0
          },
          "at": 0,
          "d": 0.2
        },
        {
          "sel": ".al-web",
          "to": {
            "clipPath": "inset(0% 100% 0% 0%)"
          },
          "at": 0.05,
          "d": 0.4,
          "e": "power3.in"
        },
        {
          "sel": ".al-handle",
          "to": {
            "opacity": 0
          },
          "at": 0,
          "d": 0.2
        },
        {
          "sel": ".al-icons .ic",
          "to": {
            "scale": 0,
            "opacity": 0,
            "transformOrigin": "50% 50%"
          },
          "at": 0,
          "d": 0.25,
          "e": "back.in(2)",
          "s": 0.05
        },
        {
          "sel": ".al-sub",
          "to": {
            "yPercent": 100,
            "opacity": 0
          },
          "at": 0.08,
          "d": 0.28,
          "e": "power2.in"
        },
        {
          "sel": ".al-title",
          "to": {
            "scaleX": 1.5,
            "opacity": 0,
            "filter": "blur(6px)",
            "transformOrigin": "50% 50%"
          },
          "at": 0.12,
          "d": 0.35,
          "e": "power3.in"
        },
        {
          "sel": ".al-bar",
          "to": {
            "clipPath": "inset(0% 100% 0% 0%)"
          },
          "at": 0.35,
          "d": 0.55,
          "e": "power3.inOut"
        },
        {
          "sel": ".al-logo",
          "to": {
            "x": -80,
            "opacity": 0
          },
          "at": 0.7,
          "d": 0.35,
          "e": "power2.in"
        }
      ],
      "ambient": [
        {
          "sel": ".al-shine",
          "from": {
            "xPercent": -150
          },
          "to": {
            "xPercent": 800
          },
          "d": 1.7,
          "e": "power2.inOut",
          "repeat": -1,
          "repeatDelay": 3.5
        }
      ]
    },
    "css": ".al{position:relative;width:1560px;height:236px}\n.al-bar{position:absolute;left:230px;top:0;width:1330px;height:172px;filter:drop-shadow(0 12px 22px rgba(0,0,0,.35))}\n.al-barshape{position:absolute;inset:0;overflow:hidden;clip-path:polygon(0 0,95.2% 0,100% 50%,95.2% 100%,0 100%);background:linear-gradient(90deg,var(--a) 0%,var(--a) 15%,var(--b) 100%)}\n.al-barshape:after{content:\"\";position:absolute;inset:0 0 52% 0;background:linear-gradient(180deg,rgba(255,255,255,.16),rgba(255,255,255,0))}\n.al-shine{position:absolute;top:0;bottom:0;left:0;width:12%;background:linear-gradient(100deg,transparent,rgba(255,255,255,.36),transparent);transform:translateX(-150%)}\n.al-text{position:absolute;left:330px;width:860px;top:0;height:172px;display:flex;flex-direction:column;align-items:center;justify-content:center;overflow:hidden}\n.al-title{font:800 62px/1 Montserrat,sans-serif;color:var(--t);text-shadow:0 3px 8px rgba(0,0,0,.25);white-space:nowrap}\n.al-sub{margin-top:10px;font:700 36px/1 Montserrat,sans-serif;color:var(--t);white-space:nowrap}\n.al-right{position:absolute;left:1190px;width:300px;top:0;height:172px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px}\n.al-icons{display:flex;gap:20px;color:var(--t)}\n.al-icons .ic{width:44px;height:44px;color:var(--t)}\n.al-handle{font:500 26px/1 Montserrat,sans-serif;color:var(--t);white-space:nowrap}\n.al-logo{position:absolute;left:0;top:0;width:330px;height:172px;filter:drop-shadow(6px 0 14px rgba(0,0,0,.45))}\n.al-logoshape{position:absolute;inset:0;clip-path:polygon(0 0,80% 0,100% 50%,80% 100%,0 100%);background:linear-gradient(135deg,#3a3a3f 0%,#121214 55%,#000 100%);display:flex;align-items:center;justify-content:center;padding:14px 74px 14px 26px}\n.al-logoshape .pkg-img{max-height:130px}\n.al-logoshape .pkg-fallback{font:800 54px/.98 Montserrat,sans-serif;color:#fff;text-align:center;white-space:nowrap}\n.al-web{position:absolute;left:0;top:180px;width:860px;height:52px;filter:drop-shadow(0 8px 14px rgba(0,0,0,.3))}\n.al-webshape{position:absolute;inset:0;clip-path:polygon(0 0,96.5% 0,100% 50%,96.5% 100%,0 100%);background:linear-gradient(180deg,#ffffff 0%,#e6e8ee 60%,#c9ccd5 100%)}\n.al-webtext{position:absolute;left:28px;top:0;height:52px;display:flex;align-items:center;font:500 27px/1 Montserrat,sans-serif;color:#2b2b33;white-space:nowrap}",
    "html": "<div class=\"al\">\n  <div class=\"al-web\"><div class=\"al-webshape\"></div><div class=\"al-webtext\">{{website}}</div></div>\n  <div class=\"al-bar\"><div class=\"al-barshape\"><i class=\"al-shine\"></i></div></div>\n  <div class=\"al-text\">\n    <div class=\"al-title\">{{title}}</div>\n    {{#subtitle}}<div class=\"al-sub\">{{subtitle}}</div>{{/subtitle}}\n  </div>\n  <div class=\"al-right\">\n    <div class=\"al-icons\">{{brands:socials}}</div>\n    {{#handle}}<div class=\"al-handle\">{{handle}}</div>{{/handle}}\n  </div>\n  <div class=\"al-logo\"><div class=\"al-logoshape\">{{image:logo|logotext}}</div></div>\n</div>"
  },
  {
    "format": "mce-graphic@1",
    "id": "contact-bar",
    "version": 1,
    "name": "Contact Bar",
    "category": "announcements",
    "description": "Two-tier contact bar: a light caption strip above a bold bar with a round icon and your email, phone or handle. The bar wipes in, the caption slides across, the icon pops and the contact rises",
    "color": "#3d0b10",
    "hold": 10,
    "placement": {
      "x": 110,
      "y": 70,
      "scale": 1
    },
    "fields": [
      {
        "key": "caption",
        "label": "Caption",
        "type": "text",
        "default": "For prayer requests, counselling and general enquiries"
      },
      {
        "key": "contact",
        "label": "Email, phone or handle",
        "type": "text",
        "default": "hello@yourchurch.org"
      },
      {
        "key": "icon",
        "label": "Icon",
        "type": "select",
        "options": "icons",
        "default": "mail"
      },
      {
        "key": "bar",
        "label": "Bar colour",
        "type": "color",
        "default": "#3d0b10",
        "shades": true
      },
      {
        "key": "t",
        "label": "Contact text colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "strip",
        "label": "Caption strip colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "stript",
        "label": "Caption text colour",
        "type": "color",
        "default": "#1a1a1a"
      },
      {
        "key": "circle",
        "label": "Icon circle colour",
        "type": "color",
        "default": "#ffffff"
      }
    ],
    "animation": {
      "in": [
        [
          ".cb-bar",
          "wipeL",
          0,
          {
            "d": 0.7
          }
        ],
        [
          ".cb-strip",
          "wipeL",
          0.25,
          {
            "d": 0.6
          }
        ],
        [
          ".cb-cap",
          "left",
          0.55,
          {
            "d": 0.5
          }
        ],
        [
          ".cb-icon",
          "pop",
          0.5,
          {
            "d": 0.5
          }
        ],
        [
          ".cb-contact",
          "maskUp",
          0.6,
          {
            "d": 0.55
          }
        ]
      ],
      "out": [
        {
          "sel": ".cb-contact",
          "to": {
            "yPercent": -100,
            "opacity": 0
          },
          "at": 0,
          "d": 0.3,
          "e": "power2.in"
        },
        {
          "sel": ".cb-cap",
          "to": {
            "x": 40,
            "opacity": 0
          },
          "at": 0,
          "d": 0.25,
          "e": "power2.in"
        },
        {
          "sel": ".cb-icon",
          "to": {
            "scale": 0,
            "opacity": 0,
            "transformOrigin": "50% 50%"
          },
          "at": 0.05,
          "d": 0.3,
          "e": "back.in(2)"
        },
        {
          "sel": ".cb-strip",
          "to": {
            "clipPath": "inset(0% 0% 0% 100%)"
          },
          "at": 0.15,
          "d": 0.4,
          "e": "power3.in"
        },
        {
          "sel": ".cb-bar",
          "to": {
            "clipPath": "inset(0% 0% 0% 100%)"
          },
          "at": 0.3,
          "d": 0.55,
          "e": "power3.inOut"
        }
      ],
      "ambient": [
        {
          "sel": ".cb-shine",
          "from": {
            "xPercent": -150
          },
          "to": {
            "xPercent": 900
          },
          "d": 1.6,
          "e": "power2.inOut",
          "repeat": -1,
          "repeatDelay": 4
        }
      ]
    },
    "css": ".cb{position:relative;width:max-content;min-width:1000px;max-width:1720px}\n.cb-strip{position:relative;height:66px;display:flex;align-items:center;padding:0 34px;background:var(--strip);box-shadow:0 6px 18px rgba(0,0,0,.18)}\n.cb-cap{font:600 34px/1 Montserrat,Arial,sans-serif;color:var(--stript);white-space:nowrap}\n.cb-bar{position:relative;overflow:hidden;height:150px;display:flex;align-items:center;gap:34px;padding:0 64px 0 36px;background:linear-gradient(180deg,var(--bar) 0%,var(--bar) 70%,var(--bar-d) 130%);box-shadow:0 14px 34px rgba(0,0,0,.4)}\n.cb-shine{position:absolute;top:0;bottom:0;left:0;width:10%;background:linear-gradient(100deg,transparent,rgba(255,255,255,.14),transparent);transform:translateX(-150%)}\n.cb-icon{position:relative;flex:0 0 auto;width:108px;height:108px;border-radius:50%;background:var(--circle);display:flex;align-items:center;justify-content:center;color:var(--bar);font-size:66px}\n.cb-contact{position:relative;font:800 84px/1 Montserrat,Arial,sans-serif;color:var(--t);letter-spacing:-0.01em;white-space:nowrap;padding-bottom:6px}",
    "html": "<div class=\"cb\">\n  {{#caption}}<div class=\"cb-strip\"><div class=\"cb-cap\">{{caption}}</div></div>{{/caption}}\n  <div class=\"cb-bar\"><i class=\"cb-shine\"></i>\n    <div class=\"cb-icon\">{{icon:icon}}</div>\n    <div class=\"cb-contact\">{{contact}}</div>\n  </div>\n</div>"
  },
  {
    "format": "mce-graphic@1",
    "id": "testimony-bar",
    "version": 1,
    "name": "Share Your Testimony",
    "category": "announcements",
    "description": "Wide red panel with diagonal stripes, a bold headline and one or two contact boxes. The panel wipes in, the stripes slide in, the headline rises and the boxes grow out one after the other",
    "color": "#9b1414",
    "hold": 10,
    "placement": {
      "x": 110,
      "y": 60,
      "scale": 1
    },
    "fields": [
      {
        "key": "title",
        "label": "Headline",
        "type": "text",
        "default": "SHARE YOUR TESTIMONIES"
      },
      {
        "key": "contact1",
        "label": "First contact",
        "type": "text",
        "default": "testimonies@yourchurch.org"
      },
      {
        "key": "contact2",
        "label": "Second contact (leave empty to hide)",
        "type": "text",
        "default": "share@yourchurch.org"
      },
      {
        "key": "panel",
        "label": "Panel colour",
        "type": "color",
        "default": "#9b1414",
        "shades": true
      },
      {
        "key": "box1",
        "label": "First box colour",
        "type": "color",
        "default": "#7a0e0e"
      },
      {
        "key": "box2",
        "label": "Second box colour",
        "type": "color",
        "default": "#c0392b"
      },
      {
        "key": "t",
        "label": "Text colour",
        "type": "color",
        "default": "#ffffff"
      }
    ],
    "animation": {
      "in": [
        [
          ".tb-panel",
          "wipeL",
          0,
          {
            "d": 0.75
          }
        ],
        {
          "sel": ".tb-stripes",
          "from": {
            "xPercent": 40,
            "opacity": 0
          },
          "to": {
            "xPercent": 0,
            "opacity": 1
          },
          "at": 0.35,
          "d": 0.8,
          "e": "power3.out"
        },
        [
          ".tb-title",
          "maskUp",
          0.45,
          {
            "d": 0.55
          }
        ],
        [
          ".tb-box",
          "growX",
          0.7,
          {
            "d": 0.55,
            "s": 0.15
          }
        ],
        [
          ".tb-box span",
          "fade",
          0.95,
          {
            "d": 0.4,
            "s": 0.15
          }
        ]
      ],
      "out": [
        {
          "sel": ".tb-box span",
          "to": {
            "opacity": 0
          },
          "at": 0,
          "d": 0.2
        },
        {
          "sel": ".tb-box",
          "to": {
            "scaleX": 0,
            "transformOrigin": "100% 50%"
          },
          "at": 0.05,
          "d": 0.35,
          "e": "power3.in",
          "s": 0.08
        },
        {
          "sel": ".tb-title",
          "to": {
            "yPercent": -100,
            "opacity": 0
          },
          "at": 0.05,
          "d": 0.3,
          "e": "power2.in"
        },
        {
          "sel": ".tb-stripes",
          "to": {
            "xPercent": 40,
            "opacity": 0
          },
          "at": 0.1,
          "d": 0.35,
          "e": "power2.in"
        },
        {
          "sel": ".tb-panel",
          "to": {
            "clipPath": "inset(0% 0% 0% 100%)"
          },
          "at": 0.3,
          "d": 0.55,
          "e": "power3.inOut"
        }
      ],
      "ambient": [
        {
          "sel": ".tb-shine",
          "from": {
            "xPercent": -150
          },
          "to": {
            "xPercent": 900
          },
          "d": 1.8,
          "e": "power2.inOut",
          "repeat": -1,
          "repeatDelay": 4.5
        }
      ]
    },
    "css": ".tb{position:relative;width:1700px}\n.tb-panel{position:relative;overflow:hidden;padding:30px 70px 30px;display:flex;flex-direction:column;align-items:center;gap:22px;border-radius:6px;background:linear-gradient(180deg,var(--panel) 0%,var(--panel) 60%,var(--panel-d) 125%);box-shadow:0 14px 34px rgba(0,0,0,.4)}\n.tb-stripes{position:absolute;top:0;right:0;bottom:0;width:30%;background:repeating-linear-gradient(-55deg,rgba(255,255,255,.10) 0 3px,transparent 3px 16px);-webkit-mask-image:linear-gradient(90deg,transparent,#000 60%);mask-image:linear-gradient(90deg,transparent,#000 60%)}\n.tb-shine{position:absolute;top:0;bottom:0;left:0;width:10%;background:linear-gradient(100deg,transparent,rgba(255,255,255,.14),transparent);transform:translateX(-150%)}\n.tb-title{position:relative;font:800 74px/1 Montserrat,Arial,sans-serif;color:var(--t);letter-spacing:.01em;white-space:nowrap;text-shadow:0 3px 8px rgba(0,0,0,.25)}\n.tb-boxes{position:relative;display:flex;gap:24px;justify-content:center;width:100%}\n.tb-box{flex:1 1 0;max-width:760px;display:flex;align-items:center;justify-content:center;padding:16px 26px;border-radius:4px}\n.tb-box1{background:var(--box1)}\n.tb-box2{background:var(--box2)}\n.tb-box span{font:700 38px/1 Montserrat,Arial,sans-serif;color:var(--t);white-space:nowrap}",
    "html": "<div class=\"tb\">\n  <div class=\"tb-panel\"><i class=\"tb-stripes\"></i><i class=\"tb-shine\"></i>\n    <div class=\"tb-title\">{{title}}</div>\n    <div class=\"tb-boxes\">\n      {{#contact1}}<div class=\"tb-box tb-box1\"><span>{{contact1}}</span></div>{{/contact1}}\n      {{#contact2}}<div class=\"tb-box tb-box2\"><span>{{contact2}}</span></div>{{/contact2}}\n    </div>\n  </div>\n</div>"
  },
  {
    "format": "mce-graphic@1",
    "id": "question-bar",
    "version": 1,
    "name": "Question & Answer Bar",
    "category": "service",
    "description": "Sermon point in two tiers: a white question strip above a solid colour bar with the answer in bold capitals. The bar wipes in, the question slides across and the answer rises in",
    "color": "#1d4ed8",
    "hold": 0,
    "placement": {
      "x": 110,
      "y": 60,
      "scale": 1
    },
    "fields": [
      {
        "key": "question",
        "label": "Question / heading",
        "type": "text",
        "default": "YOUR QUESTION HERE"
      },
      {
        "key": "answer",
        "label": "Answer (wraps on its own; press Enter for a new line)",
        "type": "text",
        "default": "YOUR ANSWER OR KEY POINT GOES HERE AND WRAPS ONTO A SECOND LINE",
        "multiline": true
      },
      {
        "key": "size",
        "label": "Answer size",
        "type": "select",
        "default": "l",
        "options": [
          {
            "value": "m",
            "label": "Medium"
          },
          {
            "value": "l",
            "label": "Large"
          },
          {
            "value": "xl",
            "label": "Extra large"
          }
        ]
      },
      {
        "key": "bar",
        "label": "Answer bar colour",
        "type": "color",
        "default": "#1d4ed8",
        "shades": true
      },
      {
        "key": "t",
        "label": "Answer text colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "strip",
        "label": "Question strip colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "stript",
        "label": "Question text colour",
        "type": "color",
        "default": "#000000"
      }
    ],
    "animation": {
      "in": [
        [
          ".qb-bar",
          "wipeL",
          0,
          {
            "d": 0.7
          }
        ],
        [
          ".qb-strip",
          "wipeL",
          0.2,
          {
            "d": 0.55
          }
        ],
        [
          ".qb-q",
          "left",
          0.45,
          {
            "d": 0.45
          }
        ],
        [
          ".qb-a",
          "up",
          0.55,
          {
            "d": 0.6
          }
        ]
      ],
      "out": [
        {
          "sel": ".qb-a",
          "to": {
            "y": -20,
            "opacity": 0
          },
          "at": 0,
          "d": 0.3,
          "e": "power2.in"
        },
        {
          "sel": ".qb-q",
          "to": {
            "x": 40,
            "opacity": 0
          },
          "at": 0,
          "d": 0.25,
          "e": "power2.in"
        },
        {
          "sel": ".qb-strip",
          "to": {
            "clipPath": "inset(0% 0% 0% 100%)"
          },
          "at": 0.12,
          "d": 0.4,
          "e": "power3.in"
        },
        {
          "sel": ".qb-bar",
          "to": {
            "clipPath": "inset(0% 0% 0% 100%)"
          },
          "at": 0.28,
          "d": 0.55,
          "e": "power3.inOut"
        }
      ]
    },
    "css": ".qb{position:relative;width:1700px}\n.qb-strip{position:relative;height:72px;display:flex;align-items:center;padding:0 30px;background:var(--strip);border-radius:6px 6px 0 0;box-shadow:0 6px 18px rgba(0,0,0,.18)}\n.qb-q{font:700 48px/1 Arimo,Arial,Helvetica,sans-serif;color:var(--stript);text-transform:uppercase;white-space:nowrap}\n.qb-bar{position:relative;overflow:hidden;padding:20px 40px 26px;border-radius:0 0 6px 6px;background:var(--bar);box-shadow:0 14px 34px rgba(0,0,0,.4)}\n.qb-a{font:700 78px/1.12 Arimo,Arial,Helvetica,sans-serif;color:var(--t);text-transform:uppercase;white-space:normal;text-shadow:0 2px 4px rgba(0,0,0,.3)}\n.qb-sz-m .qb-a{font:700 62px/1.14 Arimo,Arial,Helvetica,sans-serif}\n.qb-sz-xl .qb-a{font:700 92px/1.08 Arimo,Arial,Helvetica,sans-serif}",
    "html": "<div class=\"qb qb-sz-{{size}}\">\n  {{#question}}<div class=\"qb-strip\"><div class=\"qb-q\">{{question}}</div></div>{{/question}}\n  <div class=\"qb-bar\"><div class=\"qb-a\">{{answer|br}}</div></div>\n</div>"
  },
  {
    "format": "mce-graphic@1",
    "id": "quote-card",
    "version": 1,
    "name": "Quote",
    "category": "quotes",
    "description": "Quote graphic for a lower third or the full screen. Letters track in one by one, highlight or underline bars sweep across each line, quote marks snap in and the name follows; on the way out the letters fold away from the end",
    "color": "#e3171c",
    "hold": 0,
    "placement": {
      "x": 120,
      "y": 90,
      "scale": 1
    },
    "fields": [
      {
        "key": "quote",
        "label": "Quote (wraps on its own; press Enter for a new line)",
        "type": "text",
        "multiline": true,
        "default": "Your quote goes here. Keep it short and it will look its best on screen."
      },
      {
        "key": "author",
        "label": "Name",
        "type": "text",
        "default": "Speaker Name"
      },
      {
        "key": "role",
        "label": "Title or source (optional)",
        "type": "text",
        "default": ""
      },
      {
        "key": "layout",
        "label": "Layout",
        "type": "select",
        "default": "lower",
        "options": [
          {
            "value": "lower",
            "label": "Lower third"
          },
          {
            "value": "full",
            "label": "Fullscreen"
          }
        ]
      },
      {
        "key": "look",
        "label": "Style",
        "type": "select",
        "default": "marker",
        "options": [
          {
            "value": "marker",
            "label": "Highlight bars"
          },
          {
            "value": "underline",
            "label": "Underline"
          },
          {
            "value": "clean",
            "label": "Clean"
          }
        ]
      },
      {
        "key": "marks",
        "label": "Quote marks",
        "type": "select",
        "default": "big",
        "options": [
          {
            "value": "big",
            "label": "Big accent marks"
          },
          {
            "value": "inline",
            "label": "Inline quotes only"
          },
          {
            "value": "none",
            "label": "None"
          }
        ]
      },
      {
        "key": "align",
        "label": "Alignment",
        "type": "select",
        "default": "auto",
        "options": [
          {
            "value": "auto",
            "label": "Auto (left, centred on fullscreen)"
          },
          {
            "value": "left",
            "label": "Left"
          },
          {
            "value": "center",
            "label": "Centre"
          }
        ]
      },
      {
        "key": "size",
        "label": "Text size",
        "type": "select",
        "default": "m",
        "options": [
          {
            "value": "s",
            "label": "Small"
          },
          {
            "value": "m",
            "label": "Medium"
          },
          {
            "value": "l",
            "label": "Large"
          }
        ]
      },
      {
        "key": "backing",
        "label": "Lower third backing",
        "type": "select",
        "default": "shade",
        "options": [
          {
            "value": "shade",
            "label": "Soft shade"
          },
          {
            "value": "panel",
            "label": "Dark panel"
          },
          {
            "value": "none",
            "label": "None"
          }
        ]
      },
      {
        "key": "fill",
        "label": "Fullscreen background",
        "type": "select",
        "default": "solid",
        "options": [
          {
            "value": "solid",
            "label": "Solid colour"
          },
          {
            "value": "dim",
            "label": "Dim the video"
          },
          {
            "value": "none",
            "label": "Transparent"
          }
        ]
      },
      {
        "key": "frame",
        "label": "Fullscreen corner frame",
        "type": "select",
        "default": "show",
        "options": [
          {
            "value": "show",
            "label": "Show"
          },
          {
            "value": "hide",
            "label": "Hide"
          }
        ]
      },
      {
        "key": "accent",
        "label": "Accent colour",
        "type": "color",
        "default": "#e3171c",
        "shades": true
      },
      {
        "key": "t",
        "label": "Quote text colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "at",
        "label": "Name colour",
        "type": "color",
        "default": "#d6d6d6"
      },
      {
        "key": "bg",
        "label": "Background colour",
        "type": "color",
        "default": "#151515",
        "shades": true
      }
    ],
    "animation": {
      "in": [
        {
          "sel": ".qt-bg",
          "from": {
            "opacity": 0
          },
          "to": {
            "opacity": 1
          },
          "at": 0,
          "d": 0.5,
          "e": "power1.out"
        },
        {
          "sel": ".qt-c",
          "from": {
            "opacity": 0,
            "scale": 1.35
          },
          "to": {
            "opacity": 1,
            "scale": 1
          },
          "at": 0.1,
          "d": 0.6,
          "e": "expo.out",
          "s": 0.05
        },
        {
          "sel": ".qt-panel",
          "from": {
            "opacity": 0,
            "scaleX": 0.85,
            "transformOrigin": "0% 50%"
          },
          "to": {
            "opacity": 0.94,
            "scaleX": 1
          },
          "at": 0,
          "d": 0.6,
          "e": "expo.out"
        },
        {
          "sel": ".qt-mk i",
          "from": {
            "opacity": 0,
            "y": -26,
            "skewX": -18
          },
          "to": {
            "opacity": 1,
            "y": 0,
            "skewX": 0
          },
          "at": 0.15,
          "d": 0.45,
          "e": "back.out(2)",
          "s": 0.08
        },
        {
          "sel": ".qt-hl",
          "from": {
            "--hw": "0%"
          },
          "to": {
            "--hw": "100%"
          },
          "at": 0.6,
          "d": 0.9,
          "e": "expo.inOut"
        },
        {
          "sel": ".qt-q .ch",
          "from": {
            "opacity": 0,
            "x": 28,
            "scale": 0.45,
            "transformOrigin": "0% 80%"
          },
          "to": {
            "opacity": 1,
            "x": 0,
            "scale": 1
          },
          "at": 0.25,
          "d": 0.55,
          "e": "expo.out",
          "s": 0.022,
          "sa": 1.1
        },
        {
          "sel": ".qt-mk-c i",
          "from": {
            "opacity": 0,
            "y": 26,
            "skewX": -18
          },
          "to": {
            "opacity": 1,
            "y": 0,
            "skewX": 0
          },
          "at": 1.2,
          "d": 0.45,
          "e": "back.out(2)",
          "s": 0.08
        },
        {
          "sel": ".qt-dash",
          "from": {
            "scaleX": 0,
            "transformOrigin": "0% 50%"
          },
          "to": {
            "scaleX": 1
          },
          "at": 1,
          "d": 0.5,
          "e": "expo.out"
        },
        {
          "sel": ".qt-by .ch",
          "from": {
            "opacity": 0,
            "x": 16
          },
          "to": {
            "opacity": 1,
            "x": 0
          },
          "at": 1.1,
          "d": 0.45,
          "e": "power3.out",
          "s": 0.025,
          "sa": 0.6
        },
        {
          "sel": ".qt-r",
          "from": {
            "opacity": 0,
            "x": -12
          },
          "to": {
            "opacity": 1,
            "x": 0
          },
          "at": 1.4,
          "d": 0.45,
          "e": "power3.out"
        }
      ],
      "out": [
        {
          "sel": ".qt-r",
          "to": {
            "opacity": 0
          },
          "at": 0,
          "d": 0.2
        },
        {
          "sel": ".qt-by .ch",
          "to": {
            "opacity": 0,
            "y": -10
          },
          "at": 0,
          "d": 0.25,
          "e": "power2.in",
          "s": 0.015,
          "sa": 0.25,
          "fromEnd": true
        },
        {
          "sel": ".qt-dash",
          "to": {
            "scaleX": 0
          },
          "at": 0.1,
          "d": 0.3,
          "e": "power2.in"
        },
        {
          "sel": ".qt-mk-c i, .qt-mk i",
          "to": {
            "opacity": 0,
            "scale": 0.4
          },
          "at": 0,
          "d": 0.25,
          "e": "power2.in",
          "s": 0.04
        },
        {
          "sel": ".qt-q .ch",
          "to": {
            "opacity": 0,
            "y": -16,
            "scale": 0.5
          },
          "at": 0.05,
          "d": 0.3,
          "e": "power2.in",
          "s": 0.012,
          "sa": 0.7,
          "fromEnd": true
        },
        {
          "sel": ".qt-hl",
          "to": {
            "--hw": "0%"
          },
          "at": 0.35,
          "d": 0.5,
          "e": "power3.inOut"
        },
        {
          "sel": ".qt-panel",
          "to": {
            "opacity": 0,
            "scaleX": 0.9
          },
          "at": 0.55,
          "d": 0.4,
          "e": "power2.in"
        },
        {
          "sel": ".qt-c",
          "to": {
            "opacity": 0,
            "scale": 1.3
          },
          "at": 0.5,
          "d": 0.4,
          "e": "power2.in"
        },
        {
          "sel": ".qt-bg",
          "to": {
            "opacity": 0
          },
          "at": 0.7,
          "d": 0.45,
          "e": "power1.in"
        }
      ],
      "ambient": [
        {
          "sel": ".qt-c",
          "to": {
            "scale": 1.025
          },
          "d": 2.4,
          "yoyo": true,
          "e": "sine.inOut"
        }
      ]
    },
    "css": "\n.qt{position:relative;width:max-content;max-width:1280px}\n.qt-bg{display:none}\n.qt-in{position:relative;padding:34px 56px 40px 52px}\n.qt-panel{position:absolute;inset:0;display:none}\n.qt-bk-shade .qt-panel{display:block;inset:-80px -220px -90px -160px;background:radial-gradient(closest-side,rgba(0,0,0,.62),rgba(0,0,0,.38) 55%,rgba(0,0,0,0))}\n.qt-bk-panel .qt-panel{display:block;background:linear-gradient(100deg,var(--bg) 0%,var(--bg) 60%,var(--bg-d) 100%);opacity:.94;box-shadow:0 18px 40px rgba(0,0,0,.45);border-left:8px solid var(--accent)}\n.qt-mk{position:relative;display:flex;gap:9px;height:44px;margin:0 0 14px 4px}\n.qt-mk i,.qt-mk-c i{display:block;width:22px;height:40px;background:var(--accent);transform:skewX(-16deg);border-radius:2px}\n.qt-mk-c{display:inline-flex;gap:7px;height:30px;margin-left:16px;vertical-align:-0.02em}\n.qt-mk-c i{width:16px;height:30px}\n.qt-mk-none .qt-mk,.qt-mk-none .qt-mk-c,.qt-mk-inline .qt-mk,.qt-mk-inline .qt-mk-c{display:none}\n.qt-mk-none .qt-q .qt-oq{display:none}\n.qt-q{position:relative;font:700 56px/1.26 'Saira Semi Condensed',Arial,sans-serif;color:var(--t);letter-spacing:.005em;white-space:normal;text-shadow:0 2px 4px rgba(0,0,0,.28)}\n.qt-q .w{display:inline-block;white-space:nowrap}\n.qt-q .ch{display:inline-block}\n.qt-hl{--hw:100%;padding:0 .16em;margin:0 -.16em;background-repeat:no-repeat;background-position:0 0;-webkit-box-decoration-break:clone;box-decoration-break:clone}\n.qt-lk-marker .qt-hl{background-image:linear-gradient(var(--accent),var(--accent));background-size:var(--hw) 100%;text-shadow:none}\n.qt-lk-underline .qt-hl{background-image:linear-gradient(var(--accent),var(--accent));background-position:0 92%;background-size:var(--hw) 6px}\n.qt-sz-s .qt-q{font-size:44px}\n.qt-sz-l .qt-q{font-size:68px}\n.qt-by{position:relative;display:flex;align-items:center;gap:14px;margin-top:20px;font:400 30px/1 Roboto,Arial,sans-serif;color:var(--at);letter-spacing:.06em;white-space:nowrap}\n.qt-by .w{display:inline-block}\n.qt-by .ch{display:inline-block}\n.qt-dash{display:block;flex:none;width:38px;height:3px;background:var(--accent)}\n.qt-a{font-weight:500}\n.qt-r{opacity:.75;font-size:.82em;padding-left:14px;border-left:2px solid rgba(255,255,255,.35)}\n.qt-al-center,.qt-l-full.qt-al-auto{text-align:center}\n.qt-al-center .qt-mk,.qt-l-full.qt-al-auto .qt-mk{justify-content:center;margin-left:0}\n.qt-al-center .qt-by,.qt-l-full.qt-al-auto .qt-by{justify-content:center}\n\n.qt-l-full{width:1920px;max-width:none;height:1080px;display:flex;align-items:center;justify-content:center}\n.qt-l-full .qt-bg{display:block;position:absolute;inset:0}\n.qt-l-full.qt-fl-solid .qt-bg{background:radial-gradient(ellipse at 50% 45%,var(--bg-l) 0%,var(--bg) 55%,var(--bg-d) 120%)}\n.qt-l-full.qt-fl-dim .qt-bg{background:radial-gradient(ellipse at 50% 50%,rgba(0,0,0,.55),rgba(0,0,0,.82))}\n.qt-l-full .qt-panel{display:none!important}\n.qt-l-full .qt-in{max-width:1440px;padding:0}\n.qt-l-full .qt-q{font-size:92px;line-height:1.22;text-wrap:balance}\n.qt-l-full.qt-sz-s .qt-q{font-size:74px}\n.qt-l-full.qt-sz-l .qt-q{font-size:112px}\n.qt-l-full .qt-mk{height:66px;gap:13px;margin-bottom:26px}\n.qt-l-full .qt-mk i{width:32px;height:62px}\n.qt-l-full .qt-mk-c{height:46px;gap:10px;margin-left:24px}\n.qt-l-full .qt-mk-c i{width:24px;height:46px}\n.qt-l-full .qt-by{font-size:42px;margin-top:36px;gap:20px}\n.qt-l-full .qt-dash{width:56px;height:4px}\n.qt-l-full.qt-lk-underline .qt-hl{background-size:var(--hw) 9px}\n.qt-c{position:absolute;width:64px;height:64px;border:0 solid rgba(255,255,255,.75)}\n.qt-c1{left:56px;top:56px;border-width:4px 0 0 4px;transform-origin:0 0}\n.qt-c2{right:56px;top:56px;border-width:4px 4px 0 0;transform-origin:100% 0}\n.qt-c3{left:56px;bottom:56px;border-width:0 0 4px 4px;transform-origin:0 100%}\n.qt-c4{right:56px;bottom:56px;border-width:0 4px 4px 0;transform-origin:100% 100%}\n.qt-fr-hide .qt-c{display:none}\n",
    "html": "\n<div class=\"qt qt-l-{{layout}} qt-lk-{{look}} qt-mk-{{marks}} qt-al-{{align}} qt-sz-{{size}} qt-bk-{{backing}} qt-fl-{{fill}} qt-fr-{{frame}}\">\n  <div class=\"qt-bg pkg-fullscreen\"><i class=\"qt-c qt-c1\"></i><i class=\"qt-c qt-c2\"></i><i class=\"qt-c qt-c3\"></i><i class=\"qt-c qt-c4\"></i></div>\n  <div class=\"qt-in\">\n    <div class=\"qt-panel\"></div>\n    <div class=\"qt-mk\"><i></i><i></i></div>\n    <div class=\"qt-q\"><span class=\"qt-hl\"><span class=\"w qt-oq\"><span class=\"ch\">“</span></span>{{quote|chars}}<span class=\"w qt-oq\"><span class=\"ch\">”</span></span></span><span class=\"qt-mk-c\"><i></i><i></i></span></div>\n    {{#author}}<div class=\"qt-by\"><span class=\"qt-dash\"></span><span class=\"qt-a\">{{author|chars}}</span>{{#role}}<span class=\"qt-r\">{{role}}</span>{{/role}}</div>{{/author}}\n  </div>\n</div>\n"
  },
  {
    "format": "mce-graphic@1",
    "version": 2,
    "category": "quotes",
    "hold": 0,
    "placement": {
      "x": 120,
      "y": 90,
      "scale": 1
    },
    "id": "quote-tag-box",
    "name": "Quote · Tag Box",
    "color": "#0f9d58",
    "description": "Name tag sits on a solid colour box holding the quote in capitals; big quote marks snap onto the bottom corner. The tag and box wipe across, the words rise and the marks pop",
    "fields": [
      {
        "key": "quote",
        "label": "Quote (wraps on its own; press Enter for a new line)",
        "type": "text",
        "default": "Your quote goes here. Keep it short and it will look its best on screen.",
        "multiline": true
      },
      {
        "key": "author",
        "label": "Name",
        "type": "text",
        "default": "Author Name"
      },
      {
        "key": "accent",
        "label": "Box colour",
        "type": "color",
        "default": "#0f9d58",
        "shades": true
      },
      {
        "key": "t",
        "label": "Quote colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "tag",
        "label": "Name tag colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "tagt",
        "label": "Name colour",
        "type": "color",
        "default": "#111111"
      },
      {
        "key": "mk",
        "label": "Quote marks colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "layout",
        "label": "Layout",
        "type": "select",
        "default": "full",
        "options": [
          {
            "value": "full",
            "label": "Full screen (centred)"
          },
          {
            "value": "lower",
            "label": "Lower third"
          }
        ]
      },
      {
        "key": "fit",
        "label": "Size (full screen)",
        "type": "select",
        "default": "0.76",
        "options": [
          {
            "value": "0.6",
            "label": "Medium"
          },
          {
            "value": "0.76",
            "label": "Large"
          },
          {
            "value": "0.9",
            "label": "Extra large"
          }
        ]
      }
    ],
    "html": "\n<div class=\"q1\" data-pkg-layout=\"{{layout}}\" data-pkg-fit=\"{{fit}}\">\n  {{#author}}<div class=\"q1-tag\"><span>{{author}}</span></div>{{/author}}\n  <div class=\"q1-box\"><div class=\"q1-t\">{{quote|words}}</div></div>\n  <div class=\"q1-mk\"><svg viewBox=\"0 0 100 80\" fill=\"currentColor\"><path d=\"M6 0h38v38c0 22-12 38-34 42l-4-12c11-4 16-12 16-22H6z\"/><path d=\"M56 0h38v38c0 22-12 38-34 42l-4-12c11-4 16-12 16-22H56z\"/></svg></div>\n</div>",
    "css": "\n.q1{position:relative;width:max-content;max-width:1100px;padding:0 54px 40px 0}\n.q1-tag{display:inline-block;background:var(--tag);padding:8px 14px 7px}\n.q1-tag span{display:block;font:800 27px/1 Montserrat,Arial,sans-serif;color:var(--tagt);text-transform:uppercase;letter-spacing:.02em;white-space:nowrap}\n.q1-box{position:relative;background:var(--accent);padding:18px 30px 26px 18px}\n.q1-t{font:800 41px/1.22 Montserrat,Arial,sans-serif;color:var(--t);text-transform:uppercase;white-space:normal}\n.q1-t .w{display:inline-block}\n.q1-mk{position:absolute;right:0;bottom:0;width:96px;color:var(--mk);filter:drop-shadow(0 3px 6px rgba(0,0,0,.3))}\n.q1-mk svg{display:block;width:100%}\n",
    "animation": {
      "in": [
        [
          ".q1-box",
          "wipeL",
          0,
          {
            "d": 0.6
          }
        ],
        [
          ".q1-tag",
          "wipeL",
          0.25,
          {
            "d": 0.45
          }
        ],
        [
          ".q1-tag span",
          "left",
          0.4,
          {
            "d": 0.4
          }
        ],
        {
          "sel": ".q1-t .w",
          "from": {
            "y": 26,
            "opacity": 0
          },
          "to": {
            "y": 0,
            "opacity": 1
          },
          "at": 0.35,
          "d": 0.5,
          "e": "power3.out",
          "s": 0.05,
          "sa": 0.7
        },
        [
          ".q1-mk",
          "pop",
          0.8,
          {
            "d": 0.5
          }
        ]
      ],
      "out": [
        {
          "sel": ".q1-mk",
          "to": {
            "scale": 0,
            "opacity": 0
          },
          "at": 0,
          "d": 0.25,
          "e": "back.in(2)"
        },
        {
          "sel": ".q1-t .w",
          "to": {
            "y": -16,
            "opacity": 0
          },
          "at": 0,
          "d": 0.28,
          "e": "power2.in",
          "s": 0.02,
          "sa": 0.3,
          "fromEnd": true
        },
        {
          "sel": ".q1-tag",
          "to": {
            "clipPath": "inset(0% 0% 0% 100%)"
          },
          "at": 0.1,
          "d": 0.3,
          "e": "power2.in"
        },
        {
          "sel": ".q1-box",
          "to": {
            "clipPath": "inset(0% 0% 0% 100%)"
          },
          "at": 0.3,
          "d": 0.45,
          "e": "power3.inOut"
        }
      ]
    }
  },
  {
    "format": "mce-graphic@1",
    "version": 2,
    "category": "quotes",
    "hold": 0,
    "placement": {
      "x": 120,
      "y": 90,
      "scale": 1
    },
    "id": "quote-corner-frame",
    "name": "Quote · Corner Frame",
    "color": "#0f9d58",
    "description": "A thin outline frame draws itself around the quote, with a big opening mark on the top-left corner and a closing mark on the bottom-right. The words fade up inside and the name follows",
    "fields": [
      {
        "key": "quote",
        "label": "Quote (wraps on its own; press Enter for a new line)",
        "type": "text",
        "default": "Your quote goes here. Keep it short and it will look its best on screen.",
        "multiline": true
      },
      {
        "key": "author",
        "label": "Name",
        "type": "text",
        "default": "Author Name"
      },
      {
        "key": "accent",
        "label": "Frame colour",
        "type": "color",
        "default": "#0f9d58"
      },
      {
        "key": "t",
        "label": "Quote colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "mk",
        "label": "Quote marks colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "at",
        "label": "Name colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "layout",
        "label": "Layout",
        "type": "select",
        "default": "full",
        "options": [
          {
            "value": "full",
            "label": "Full screen (centred)"
          },
          {
            "value": "lower",
            "label": "Lower third"
          }
        ]
      },
      {
        "key": "fit",
        "label": "Size (full screen)",
        "type": "select",
        "default": "0.76",
        "options": [
          {
            "value": "0.6",
            "label": "Medium"
          },
          {
            "value": "0.76",
            "label": "Large"
          },
          {
            "value": "0.9",
            "label": "Extra large"
          }
        ]
      }
    ],
    "html": "\n<div class=\"q2\" data-pkg-layout=\"{{layout}}\" data-pkg-fit=\"{{fit}}\">\n  <i class=\"q2-b q2-bt\"></i><i class=\"q2-b q2-br\"></i><i class=\"q2-b q2-bb\"></i><i class=\"q2-b q2-bl\"></i>\n  <div class=\"q2-o\"><svg viewBox=\"0 0 100 80\" fill=\"currentColor\" class=\"mk-flip\"><path d=\"M6 0h38v38c0 22-12 38-34 42l-4-12c11-4 16-12 16-22H6z\"/><path d=\"M56 0h38v38c0 22-12 38-34 42l-4-12c11-4 16-12 16-22H56z\"/></svg></div>\n  <div class=\"q2-c\"><svg viewBox=\"0 0 100 80\" fill=\"currentColor\"><path d=\"M6 0h38v38c0 22-12 38-34 42l-4-12c11-4 16-12 16-22H6z\"/><path d=\"M56 0h38v38c0 22-12 38-34 42l-4-12c11-4 16-12 16-22H56z\"/></svg></div>\n  <div class=\"q2-t\">{{quote|words}}</div>\n  {{#author}}<div class=\"q2-a\">{{author|chars}}</div>{{/author}}\n</div>",
    "css": "\n.q2{position:relative;width:max-content;max-width:1000px;margin:34px 30px 30px 26px;padding:34px 40px 30px 40px}\n.q2-b{position:absolute;background:var(--accent)}\n.q2-bt{left:56px;right:0;top:0;height:3px}\n.q2-br{right:0;top:0;bottom:44px;width:3px}\n.q2-bb{left:0;right:56px;bottom:0;height:3px}\n.q2-bl{left:0;top:44px;bottom:0;width:3px}\n.q2-o{position:absolute;left:-26px;top:-34px;width:70px;color:var(--mk)}\n.q2-c{position:absolute;right:-30px;bottom:-30px;width:70px;color:var(--mk)}\n.q2-o svg,.q2-c svg{display:block;width:100%}\n.q2-t{font:600 39px/1.3 Montserrat,Arial,sans-serif;color:var(--t);white-space:normal;text-shadow:0 2px 4px rgba(0,0,0,.35)}\n.q2-t .w{display:inline-block}\n.q2-a{margin-top:14px;font:800 32px/1 Montserrat,Arial,sans-serif;color:var(--at);white-space:nowrap}\n.q2-a .w,.q2-a .ch{display:inline-block}\n.mk-flip{transform:scale(-1,-1)}\n",
    "animation": {
      "in": [
        {
          "sel": ".q2-bt",
          "from": {
            "scaleX": 0,
            "transformOrigin": "100% 50%"
          },
          "to": {
            "scaleX": 1
          },
          "at": 0,
          "d": 0.5,
          "e": "power3.inOut"
        },
        {
          "sel": ".q2-br",
          "from": {
            "scaleY": 0,
            "transformOrigin": "50% 0%"
          },
          "to": {
            "scaleY": 1
          },
          "at": 0.25,
          "d": 0.4,
          "e": "power3.inOut"
        },
        {
          "sel": ".q2-bb",
          "from": {
            "scaleX": 0,
            "transformOrigin": "0% 50%"
          },
          "to": {
            "scaleX": 1
          },
          "at": 0,
          "d": 0.5,
          "e": "power3.inOut"
        },
        {
          "sel": ".q2-bl",
          "from": {
            "scaleY": 0,
            "transformOrigin": "50% 100%"
          },
          "to": {
            "scaleY": 1
          },
          "at": 0.25,
          "d": 0.4,
          "e": "power3.inOut"
        },
        [
          ".q2-o",
          "pop",
          0.45,
          {
            "d": 0.45
          }
        ],
        [
          ".q2-c",
          "pop",
          0.6,
          {
            "d": 0.45
          }
        ],
        {
          "sel": ".q2-t .w",
          "from": {
            "y": 26,
            "opacity": 0
          },
          "to": {
            "y": 0,
            "opacity": 1
          },
          "at": 0.4,
          "d": 0.5,
          "e": "power3.out",
          "s": 0.05,
          "sa": 0.7
        },
        {
          "sel": ".q2-a .ch",
          "from": {
            "opacity": 0,
            "x": 14
          },
          "to": {
            "opacity": 1,
            "x": 0
          },
          "at": 0.9,
          "d": 0.4,
          "e": "power3.out",
          "s": 0.03,
          "sa": 0.45
        }
      ],
      "out": [
        {
          "sel": ".q2-a",
          "to": {
            "opacity": 0
          },
          "at": 0,
          "d": 0.2
        },
        {
          "sel": ".q2-t .w",
          "to": {
            "y": -16,
            "opacity": 0
          },
          "at": 0,
          "d": 0.28,
          "e": "power2.in",
          "s": 0.02,
          "sa": 0.3,
          "fromEnd": true
        },
        {
          "sel": ".q2-o, .q2-c",
          "to": {
            "scale": 0,
            "opacity": 0
          },
          "at": 0.1,
          "d": 0.25,
          "e": "back.in(2)"
        },
        {
          "sel": ".q2-bt, .q2-bb",
          "to": {
            "scaleX": 0
          },
          "at": 0.3,
          "d": 0.4,
          "e": "power3.inOut"
        },
        {
          "sel": ".q2-br, .q2-bl",
          "to": {
            "scaleY": 0
          },
          "at": 0.25,
          "d": 0.35,
          "e": "power3.inOut"
        }
      ]
    }
  },
  {
    "format": "mce-graphic@1",
    "version": 2,
    "category": "quotes",
    "hold": 0,
    "placement": {
      "x": 120,
      "y": 90,
      "scale": 1
    },
    "id": "quote-solid-box",
    "name": "Quote · Solid Box",
    "color": "#0f9d58",
    "description": "Clean colour box with the quote in capitals and the name in small caps underneath, with a quote mark hanging off the left edge. The box wipes in, then the words and the name",
    "fields": [
      {
        "key": "quote",
        "label": "Quote (wraps on its own; press Enter for a new line)",
        "type": "text",
        "default": "Your quote goes here. Keep it short and it will look its best on screen.",
        "multiline": true
      },
      {
        "key": "author",
        "label": "Name",
        "type": "text",
        "default": "Author Name"
      },
      {
        "key": "accent",
        "label": "Box colour",
        "type": "color",
        "default": "#0f9d58",
        "shades": true
      },
      {
        "key": "t",
        "label": "Quote colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "at",
        "label": "Name colour",
        "type": "color",
        "default": "#e9fff2"
      },
      {
        "key": "mk",
        "label": "Quote mark colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "layout",
        "label": "Layout",
        "type": "select",
        "default": "full",
        "options": [
          {
            "value": "full",
            "label": "Full screen (centred)"
          },
          {
            "value": "lower",
            "label": "Lower third"
          }
        ]
      },
      {
        "key": "fit",
        "label": "Size (full screen)",
        "type": "select",
        "default": "0.76",
        "options": [
          {
            "value": "0.6",
            "label": "Medium"
          },
          {
            "value": "0.76",
            "label": "Large"
          },
          {
            "value": "0.9",
            "label": "Extra large"
          }
        ]
      }
    ],
    "html": "\n<div class=\"q3\" data-pkg-layout=\"{{layout}}\" data-pkg-fit=\"{{fit}}\">\n  <div class=\"q3-mk\"><svg viewBox=\"0 0 100 80\" fill=\"currentColor\" class=\"mk-flip\"><path d=\"M6 0h38v38c0 22-12 38-34 42l-4-12c11-4 16-12 16-22H6z\"/><path d=\"M56 0h38v38c0 22-12 38-34 42l-4-12c11-4 16-12 16-22H56z\"/></svg></div>\n  <div class=\"q3-box\">\n    <div class=\"q3-t\">{{quote|words}}</div>\n    {{#author}}<div class=\"q3-a\">{{author}}</div>{{/author}}\n  </div>\n</div>",
    "css": "\n.q3{position:relative;width:max-content;max-width:1100px;padding:26px 0 0 0}\n.q3-box{position:relative;background:linear-gradient(180deg,var(--accent-l) -40%,var(--accent) 40%,var(--accent-d) 160%);padding:22px 34px 20px 34px;box-shadow:0 12px 28px rgba(0,0,0,.35)}\n.q3-mk{position:absolute;left:-18px;top:0;width:60px;color:var(--mk);z-index:1;filter:drop-shadow(0 3px 6px rgba(0,0,0,.35))}\n.q3-mk svg{display:block;width:100%}\n.q3-t{font:800 37px/1.25 Montserrat,Arial,sans-serif;color:var(--t);text-transform:uppercase;white-space:normal}\n.q3-t .w{display:inline-block}\n.q3-a{margin-top:10px;font:700 24px/1 Montserrat,Arial,sans-serif;color:var(--at);text-transform:uppercase;letter-spacing:.12em;white-space:nowrap}\n.mk-flip{transform:scale(-1,-1)}\n",
    "animation": {
      "in": [
        [
          ".q3-box",
          "wipeR",
          0,
          {
            "d": 0.6
          }
        ],
        {
          "sel": ".q3-t .w",
          "from": {
            "y": 26,
            "opacity": 0
          },
          "to": {
            "y": 0,
            "opacity": 1
          },
          "at": 0.3,
          "d": 0.5,
          "e": "power3.out",
          "s": 0.05,
          "sa": 0.7
        },
        [
          ".q3-a",
          "maskUp",
          0.8,
          {
            "d": 0.45
          }
        ],
        [
          ".q3-mk",
          "spin",
          0.5,
          {
            "d": 0.6
          }
        ]
      ],
      "out": [
        {
          "sel": ".q3-mk",
          "to": {
            "scale": 0,
            "rotation": 90,
            "opacity": 0
          },
          "at": 0,
          "d": 0.3,
          "e": "back.in(2)"
        },
        {
          "sel": ".q3-a",
          "to": {
            "opacity": 0
          },
          "at": 0,
          "d": 0.2
        },
        {
          "sel": ".q3-t .w",
          "to": {
            "y": -16,
            "opacity": 0
          },
          "at": 0,
          "d": 0.28,
          "e": "power2.in",
          "s": 0.02,
          "sa": 0.3,
          "fromEnd": true
        },
        {
          "sel": ".q3-box",
          "to": {
            "clipPath": "inset(0% 100% 0% 0%)"
          },
          "at": 0.3,
          "d": 0.45,
          "e": "power3.inOut"
        }
      ]
    }
  },
  {
    "format": "mce-graphic@1",
    "version": 2,
    "category": "quotes",
    "hold": 0,
    "placement": {
      "x": 120,
      "y": 90,
      "scale": 1
    },
    "id": "quote-clean",
    "name": "Quote · Clean",
    "color": "#ffffff",
    "description": "No box, just type: big quote marks, the quote in sentence case and a bold name. The marks fade down, each word rises in turn and the name slides up out of a mask",
    "fields": [
      {
        "key": "quote",
        "label": "Quote (wraps on its own; press Enter for a new line)",
        "type": "text",
        "default": "Your quote goes here. Keep it short and it will look its best on screen.",
        "multiline": true
      },
      {
        "key": "author",
        "label": "Name",
        "type": "text",
        "default": "Author Name"
      },
      {
        "key": "t",
        "label": "Quote colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "mk",
        "label": "Quote marks colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "at",
        "label": "Name colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "shade",
        "label": "Soft shade behind",
        "type": "select",
        "default": "show",
        "options": [
          {
            "value": "show",
            "label": "Show"
          },
          {
            "value": "hide",
            "label": "Hide"
          }
        ]
      },
      {
        "key": "layout",
        "label": "Layout",
        "type": "select",
        "default": "full",
        "options": [
          {
            "value": "full",
            "label": "Full screen (centred)"
          },
          {
            "value": "lower",
            "label": "Lower third"
          }
        ]
      },
      {
        "key": "fit",
        "label": "Size (full screen)",
        "type": "select",
        "default": "0.76",
        "options": [
          {
            "value": "0.6",
            "label": "Medium"
          },
          {
            "value": "0.76",
            "label": "Large"
          },
          {
            "value": "0.9",
            "label": "Extra large"
          }
        ]
      }
    ],
    "html": "\n<div class=\"q4 q4-sh-{{shade}}\" data-pkg-layout=\"{{layout}}\" data-pkg-fit=\"{{fit}}\">\n  <div class=\"q4-sh\"></div>\n  <div class=\"q4-mk\"><svg viewBox=\"0 0 100 80\" fill=\"currentColor\"><path d=\"M6 0h38v38c0 22-12 38-34 42l-4-12c11-4 16-12 16-22H6z\"/><path d=\"M56 0h38v38c0 22-12 38-34 42l-4-12c11-4 16-12 16-22H56z\"/></svg></div>\n  <div class=\"q4-t\">{{quote|words}}</div>\n  {{#author}}<div class=\"q4-ar\"><div class=\"q4-a\">{{author}}</div></div>{{/author}}\n</div>",
    "css": "\n.q4{position:relative;width:max-content;max-width:800px}\n.q4-sh{position:absolute;inset:-70px -200px -70px -120px;background:radial-gradient(closest-side,rgba(0,0,0,.55),rgba(0,0,0,.25) 60%,rgba(0,0,0,0))}\n.q4-sh-hide .q4-sh{display:none}\n.q4-mk{position:relative;width:92px;color:var(--mk);margin-bottom:14px}\n.q4-mk svg{display:block;width:100%}\n.q4-t{position:relative;font:500 41px/1.18 Montserrat,Arial,sans-serif;color:var(--t);white-space:normal}\n.q4-t .w{display:inline-block}\n.q4-ar{position:relative;overflow:hidden;margin-top:14px}\n.q4-a{font:800 49px/1.1 Montserrat,Arial,sans-serif;color:var(--at);white-space:nowrap}\n",
    "animation": {
      "in": [
        [
          ".q4-sh",
          "fade",
          0,
          {
            "d": 0.5
          }
        ],
        [
          ".q4-mk",
          "down",
          0,
          {
            "d": 0.5
          }
        ],
        {
          "sel": ".q4-t .w",
          "from": {
            "y": 26,
            "opacity": 0
          },
          "to": {
            "y": 0,
            "opacity": 1
          },
          "at": 0.15,
          "d": 0.5,
          "e": "power3.out",
          "s": 0.05,
          "sa": 0.9
        },
        [
          ".q4-a",
          "slideUp",
          0.7,
          {
            "d": 0.55
          }
        ]
      ],
      "out": [
        {
          "sel": ".q4-a",
          "to": {
            "yPercent": 105
          },
          "at": 0,
          "d": 0.3,
          "e": "power2.in"
        },
        {
          "sel": ".q4-t .w",
          "to": {
            "y": -16,
            "opacity": 0
          },
          "at": 0.05,
          "d": 0.28,
          "e": "power2.in",
          "s": 0.02,
          "sa": 0.3,
          "fromEnd": true
        },
        {
          "sel": ".q4-mk",
          "to": {
            "y": -20,
            "opacity": 0
          },
          "at": 0.3,
          "d": 0.3,
          "e": "power2.in"
        },
        {
          "sel": ".q4-sh",
          "to": {
            "opacity": 0
          },
          "at": 0.35,
          "d": 0.35
        }
      ]
    }
  },
  {
    "format": "mce-graphic@1",
    "version": 2,
    "category": "quotes",
    "hold": 0,
    "placement": {
      "x": 120,
      "y": 90,
      "scale": 1
    },
    "id": "quote-centred-tag",
    "name": "Quote · Centred Tag",
    "color": "#0f9d58",
    "description": "Centred quote in capitals with a colour quote mark above, a thin rule underneath and the name in a colour tag. The rule draws out from the middle and the name spreads in letter by letter",
    "fields": [
      {
        "key": "quote",
        "label": "Quote (wraps on its own; press Enter for a new line)",
        "type": "text",
        "default": "Your quote goes here. Keep it short and it will look its best on screen.",
        "multiline": true
      },
      {
        "key": "author",
        "label": "Name",
        "type": "text",
        "default": "Author Name"
      },
      {
        "key": "accent",
        "label": "Accent colour",
        "type": "color",
        "default": "#0f9d58"
      },
      {
        "key": "t",
        "label": "Quote colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "tagt",
        "label": "Name colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "rule",
        "label": "Rule under the quote",
        "type": "select",
        "default": "show",
        "options": [
          {
            "value": "show",
            "label": "Show"
          },
          {
            "value": "hide",
            "label": "Hide"
          }
        ]
      },
      {
        "key": "layout",
        "label": "Layout",
        "type": "select",
        "default": "full",
        "options": [
          {
            "value": "full",
            "label": "Full screen (centred)"
          },
          {
            "value": "lower",
            "label": "Lower third"
          }
        ]
      },
      {
        "key": "fit",
        "label": "Size (full screen)",
        "type": "select",
        "default": "0.76",
        "options": [
          {
            "value": "0.6",
            "label": "Medium"
          },
          {
            "value": "0.76",
            "label": "Large"
          },
          {
            "value": "0.9",
            "label": "Extra large"
          }
        ]
      }
    ],
    "html": "\n<div class=\"q5 q5-r-{{rule}}\" data-pkg-layout=\"{{layout}}\" data-pkg-fit=\"{{fit}}\">\n  <div class=\"q5-mk\"><svg viewBox=\"0 0 100 80\" fill=\"currentColor\"><path d=\"M6 0h38v38c0 22-12 38-34 42l-4-12c11-4 16-12 16-22H6z\"/><path d=\"M56 0h38v38c0 22-12 38-34 42l-4-12c11-4 16-12 16-22H56z\"/></svg></div>\n  <div class=\"q5-t\">{{quote|words}}</div>\n  <i class=\"q5-rule\"></i>\n  {{#author}}<div class=\"q5-tag\"><span>&ndash; {{author|chars}}</span></div>{{/author}}\n</div>",
    "css": "\n.q5{position:relative;width:max-content;max-width:940px;display:flex;flex-direction:column;align-items:center;text-align:center}\n.q5-mk{width:68px;color:var(--accent);margin-bottom:12px}\n.q5-mk svg{display:block;width:100%}\n.q5-t{font:800 39px/1.18 Montserrat,Arial,sans-serif;color:var(--t);text-transform:uppercase;white-space:normal;text-shadow:0 2px 4px rgba(0,0,0,.35)}\n.q5-t .w{display:inline-block}\n.q5-rule{display:block;width:100%;height:4px;margin-top:12px;background:var(--accent)}\n.q5-r-hide .q5-rule{display:none}\n.q5-tag{margin-top:10px;padding:8px 20px 9px;background:var(--accent)}\n.q5-tag span{display:block;font:800 37px/1 Montserrat,Arial,sans-serif;color:var(--tagt);text-transform:uppercase;white-space:nowrap}\n.q5-tag .w,.q5-tag .ch{display:inline-block}\n",
    "animation": {
      "in": [
        [
          ".q5-mk",
          "pop",
          0,
          {
            "d": 0.45
          }
        ],
        {
          "sel": ".q5-t .w",
          "from": {
            "y": 26,
            "opacity": 0
          },
          "to": {
            "y": 0,
            "opacity": 1
          },
          "at": 0.15,
          "d": 0.5,
          "e": "power3.out",
          "s": 0.05,
          "sa": 0.7
        },
        {
          "sel": ".q5-rule",
          "from": {
            "scaleX": 0,
            "transformOrigin": "50% 50%"
          },
          "to": {
            "scaleX": 1
          },
          "at": 0.5,
          "d": 0.6,
          "e": "expo.out"
        },
        [
          ".q5-tag",
          "wipeC",
          0.7,
          {
            "d": 0.5
          }
        ],
        {
          "sel": ".q5-tag .ch",
          "from": {
            "opacity": 0,
            "x": 22
          },
          "to": {
            "opacity": 1,
            "x": 0
          },
          "at": 0.85,
          "d": 0.4,
          "e": "power3.out",
          "s": 0.03,
          "sa": 0.4
        }
      ],
      "out": [
        {
          "sel": ".q5-tag .ch",
          "to": {
            "opacity": 0,
            "x": 20
          },
          "at": 0,
          "d": 0.25,
          "e": "power2.in",
          "s": 0.02,
          "sa": 0.25,
          "fromEnd": true
        },
        {
          "sel": ".q5-tag",
          "to": {
            "clipPath": "inset(0% 50% 0% 50%)"
          },
          "at": 0.2,
          "d": 0.35,
          "e": "power3.in"
        },
        {
          "sel": ".q5-rule",
          "to": {
            "scaleX": 0
          },
          "at": 0.25,
          "d": 0.35,
          "e": "power3.in"
        },
        {
          "sel": ".q5-t .w",
          "to": {
            "y": -16,
            "opacity": 0
          },
          "at": 0.05,
          "d": 0.28,
          "e": "power2.in",
          "s": 0.02,
          "sa": 0.3,
          "fromEnd": true
        },
        {
          "sel": ".q5-mk",
          "to": {
            "scale": 0,
            "opacity": 0
          },
          "at": 0.35,
          "d": 0.25,
          "e": "back.in(2)"
        }
      ]
    }
  },
  {
    "format": "mce-graphic@1",
    "version": 2,
    "category": "quotes",
    "hold": 0,
    "placement": {
      "x": 120,
      "y": 90,
      "scale": 1
    },
    "id": "quote-mark-block",
    "name": "Quote · Mark Block",
    "color": "#0f9d58",
    "description": "A colour square with a huge quote mark grows from a thin line, the quote in capitals slides out from behind it and the name lands in a colour tag underneath",
    "fields": [
      {
        "key": "quote",
        "label": "Quote (wraps on its own; press Enter for a new line)",
        "type": "text",
        "default": "Your short quote goes here",
        "multiline": true
      },
      {
        "key": "author",
        "label": "Name",
        "type": "text",
        "default": "Author Name"
      },
      {
        "key": "accent",
        "label": "Accent colour",
        "type": "color",
        "default": "#0f9d58",
        "shades": true
      },
      {
        "key": "mk",
        "label": "Quote mark colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "t",
        "label": "Quote colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "tagt",
        "label": "Name colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "layout",
        "label": "Layout",
        "type": "select",
        "default": "full",
        "options": [
          {
            "value": "full",
            "label": "Full screen (centred)"
          },
          {
            "value": "lower",
            "label": "Lower third"
          }
        ]
      },
      {
        "key": "fit",
        "label": "Size (full screen)",
        "type": "select",
        "default": "0.76",
        "options": [
          {
            "value": "0.6",
            "label": "Medium"
          },
          {
            "value": "0.76",
            "label": "Large"
          },
          {
            "value": "0.9",
            "label": "Extra large"
          }
        ]
      }
    ],
    "html": "\n<div class=\"q6\" data-pkg-layout=\"{{layout}}\" data-pkg-fit=\"{{fit}}\">\n  <div class=\"q6-blk\"><div class=\"q6-mk\"><svg viewBox=\"0 0 100 80\" fill=\"currentColor\"><path d=\"M6 0h38v38c0 22-12 38-34 42l-4-12c11-4 16-12 16-22H6z\"/><path d=\"M56 0h38v38c0 22-12 38-34 42l-4-12c11-4 16-12 16-22H56z\"/></svg></div></div>\n  <div class=\"q6-side\">\n    <div class=\"q6-t\">{{quote|words}}</div>\n    {{#author}}<div class=\"q6-tag\"><span>{{author}}</span></div>{{/author}}\n  </div>\n</div>",
    "css": "\n.q6{position:relative;display:flex;align-items:stretch;gap:20px;width:max-content;max-width:1300px}\n.q6-blk{position:relative;flex:none;width:200px;min-height:180px;display:flex;align-items:center;justify-content:center;background:linear-gradient(160deg,var(--accent-l) -20%,var(--accent) 50%,var(--accent-d) 150%);box-shadow:0 12px 26px rgba(0,0,0,.35)}\n.q6-mk{width:124px;color:var(--mk)}\n.q6-mk svg{display:block;width:100%}\n.q6-side{display:flex;flex-direction:column;justify-content:center;align-items:flex-start;overflow:hidden;padding:4px 0}\n.q6-t{font:800 37px/1.3 Montserrat,Arial,sans-serif;color:var(--t);text-transform:uppercase;white-space:normal;max-width:940px;text-shadow:0 2px 4px rgba(0,0,0,.35)}\n.q6-t .w{display:inline-block}\n.q6-tag{margin-top:12px;padding:8px 16px 9px;background:var(--accent)}\n.q6-tag span{display:block;font:800 41px/1 Montserrat,Arial,sans-serif;color:var(--tagt);text-transform:uppercase;white-space:nowrap}\n",
    "animation": {
      "in": [
        {
          "sel": ".q6-blk",
          "from": {
            "scaleX": 0.03,
            "transformOrigin": "100% 50%"
          },
          "to": {
            "scaleX": 1
          },
          "at": 0,
          "d": 0.55,
          "e": "expo.inOut"
        },
        [
          ".q6-mk",
          "pop",
          0.4,
          {
            "d": 0.5
          }
        ],
        {
          "sel": ".q6-t .w",
          "from": {
            "y": 26,
            "opacity": 0
          },
          "to": {
            "y": 0,
            "opacity": 1
          },
          "at": 0.4,
          "d": 0.5,
          "e": "power3.out",
          "s": 0.05,
          "sa": 0.5
        },
        [
          ".q6-tag",
          "wipeL",
          0.75,
          {
            "d": 0.45
          }
        ],
        [
          ".q6-tag span",
          "left",
          0.85,
          {
            "d": 0.4
          }
        ]
      ],
      "out": [
        {
          "sel": ".q6-tag",
          "to": {
            "clipPath": "inset(0% 100% 0% 0%)"
          },
          "at": 0,
          "d": 0.3,
          "e": "power2.in"
        },
        {
          "sel": ".q6-t .w",
          "to": {
            "y": -16,
            "opacity": 0
          },
          "at": 0.05,
          "d": 0.28,
          "e": "power2.in",
          "s": 0.02,
          "sa": 0.3,
          "fromEnd": true
        },
        {
          "sel": ".q6-mk",
          "to": {
            "scale": 0,
            "opacity": 0
          },
          "at": 0.2,
          "d": 0.25,
          "e": "back.in(2)"
        },
        {
          "sel": ".q6-blk",
          "to": {
            "scaleX": 0.03,
            "opacity": 0
          },
          "at": 0.35,
          "d": 0.45,
          "e": "expo.inOut"
        }
      ]
    }
  },
  {
    "format": "mce-graphic@1",
    "version": 2,
    "category": "quotes",
    "hold": 0,
    "placement": {
      "x": 120,
      "y": 90,
      "scale": 1
    },
    "id": "quote-outline-box",
    "name": "Quote · Outline Box",
    "color": "#0f9d58",
    "description": "A colour outline box draws itself in, a quote mark drops onto its top-left corner, the quote types in word by word and the name appears centred underneath",
    "fields": [
      {
        "key": "quote",
        "label": "Quote (wraps on its own; press Enter for a new line)",
        "type": "text",
        "default": "Your quote goes here. Keep it short and it will look its best on screen.",
        "multiline": true
      },
      {
        "key": "author",
        "label": "Name",
        "type": "text",
        "default": "Author Name"
      },
      {
        "key": "accent",
        "label": "Outline colour",
        "type": "color",
        "default": "#0f9d58"
      },
      {
        "key": "t",
        "label": "Quote colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "mk",
        "label": "Quote mark colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "at",
        "label": "Name colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "fill",
        "label": "Box fill",
        "type": "select",
        "default": "dim",
        "options": [
          {
            "value": "dim",
            "label": "Dark tint"
          },
          {
            "value": "none",
            "label": "None"
          }
        ]
      },
      {
        "key": "layout",
        "label": "Layout",
        "type": "select",
        "default": "full",
        "options": [
          {
            "value": "full",
            "label": "Full screen (centred)"
          },
          {
            "value": "lower",
            "label": "Lower third"
          }
        ]
      },
      {
        "key": "fit",
        "label": "Size (full screen)",
        "type": "select",
        "default": "0.76",
        "options": [
          {
            "value": "0.6",
            "label": "Medium"
          },
          {
            "value": "0.76",
            "label": "Large"
          },
          {
            "value": "0.9",
            "label": "Extra large"
          }
        ]
      }
    ],
    "html": "\n<div class=\"q7 q7-f-{{fill}}\" data-pkg-layout=\"{{layout}}\" data-pkg-fit=\"{{fit}}\">\n  <div class=\"q7-mk\"><svg viewBox=\"0 0 100 80\" fill=\"currentColor\"><path d=\"M6 0h38v38c0 22-12 38-34 42l-4-12c11-4 16-12 16-22H6z\"/><path d=\"M56 0h38v38c0 22-12 38-34 42l-4-12c11-4 16-12 16-22H56z\"/></svg></div>\n  <div class=\"q7-box\">\n    <div class=\"q7-bg\"></div>\n    <i class=\"q7-b q7-bt\"></i><i class=\"q7-b q7-br\"></i><i class=\"q7-b q7-bb\"></i><i class=\"q7-b q7-bl\"></i>\n    <div class=\"q7-t\">{{quote|words}}</div>\n  </div>\n  {{#author}}<div class=\"q7-a\">{{author|words}}</div>{{/author}}\n</div>",
    "css": "\n.q7{position:relative;width:max-content;max-width:1050px;display:flex;flex-direction:column;align-items:stretch}\n.q7-mk{width:74px;color:var(--mk);margin:0 0 10px 6px}\n.q7-mk svg{display:block;width:100%}\n.q7-box{position:relative;padding:18px 26px 20px}\n.q7-bg{position:absolute;inset:0;background:rgba(0,0,0,.35)}\n.q7-f-none .q7-bg{display:none}\n.q7-b{position:absolute;background:var(--accent)}\n.q7-bt{left:0;right:0;top:0;height:4px}\n.q7-bb{left:0;right:0;bottom:0;height:4px}\n.q7-bl{left:0;top:0;bottom:0;width:4px}\n.q7-br{right:0;top:0;bottom:0;width:4px}\n.q7-t{position:relative;font:700 39px/1.2 Montserrat,Arial,sans-serif;color:var(--t);white-space:normal}\n.q7-t .w{display:inline-block}\n.q7-a{margin-top:14px;text-align:center;font:800 39px/1 Montserrat,Arial,sans-serif;color:var(--at);white-space:nowrap;text-shadow:0 2px 4px rgba(0,0,0,.35)}\n.q7-a .w{display:inline-block}\n",
    "animation": {
      "in": [
        {
          "sel": ".q7-br",
          "from": {
            "scaleY": 0,
            "transformOrigin": "50% 0%"
          },
          "to": {
            "scaleY": 1
          },
          "at": 0,
          "d": 0.35,
          "e": "power2.inOut"
        },
        {
          "sel": ".q7-bb",
          "from": {
            "scaleX": 0,
            "transformOrigin": "100% 50%"
          },
          "to": {
            "scaleX": 1
          },
          "at": 0.25,
          "d": 0.4,
          "e": "power2.inOut"
        },
        {
          "sel": ".q7-bl",
          "from": {
            "scaleY": 0,
            "transformOrigin": "50% 100%"
          },
          "to": {
            "scaleY": 1
          },
          "at": 0.55,
          "d": 0.3,
          "e": "power2.inOut"
        },
        {
          "sel": ".q7-bt",
          "from": {
            "scaleX": 0,
            "transformOrigin": "0% 50%"
          },
          "to": {
            "scaleX": 1
          },
          "at": 0.75,
          "d": 0.4,
          "e": "power2.inOut"
        },
        [
          ".q7-bg",
          "fade",
          0.3,
          {
            "d": 0.5
          }
        ],
        [
          ".q7-mk",
          "down",
          0.6,
          {
            "d": 0.45
          }
        ],
        {
          "sel": ".q7-t .w",
          "from": {
            "opacity": 0
          },
          "to": {
            "opacity": 1
          },
          "at": 0.55,
          "d": 0.2,
          "e": "none",
          "s": 0.06,
          "sa": 0.9
        },
        {
          "sel": ".q7-a .w",
          "from": {
            "opacity": 0,
            "y": 10
          },
          "to": {
            "opacity": 1,
            "y": 0
          },
          "at": 1.2,
          "d": 0.4,
          "e": "power2.out",
          "s": 0.15
        }
      ],
      "out": [
        {
          "sel": ".q7-a",
          "to": {
            "opacity": 0
          },
          "at": 0,
          "d": 0.2
        },
        {
          "sel": ".q7-t .w",
          "to": {
            "opacity": 0
          },
          "at": 0,
          "d": 0.15,
          "s": 0.02,
          "sa": 0.3,
          "fromEnd": true
        },
        {
          "sel": ".q7-mk",
          "to": {
            "y": -20,
            "opacity": 0
          },
          "at": 0.1,
          "d": 0.25,
          "e": "power2.in"
        },
        {
          "sel": ".q7-bg",
          "to": {
            "opacity": 0
          },
          "at": 0.25,
          "d": 0.3
        },
        {
          "sel": ".q7-bt, .q7-bb",
          "to": {
            "scaleX": 0
          },
          "at": 0.3,
          "d": 0.35,
          "e": "power2.in"
        },
        {
          "sel": ".q7-bl, .q7-br",
          "to": {
            "scaleY": 0
          },
          "at": 0.4,
          "d": 0.3,
          "e": "power2.in"
        }
      ]
    }
  },
  {
    "format": "mce-graphic@1",
    "version": 2,
    "category": "quotes",
    "hold": 0,
    "placement": {
      "x": 120,
      "y": 90,
      "scale": 1
    },
    "id": "quote-title-pill",
    "name": "Quote · Title Pill",
    "color": "#0f9d58",
    "description": "Short title inside a rounded outline with quote marks on either side and a small subtitle under the box. The outline grows from the centre, the marks fly in from the sides and the title spreads out",
    "fields": [
      {
        "key": "title",
        "label": "Title",
        "type": "text",
        "default": "YOUR TITLE HERE"
      },
      {
        "key": "sub",
        "label": "Subtitle (optional)",
        "type": "text",
        "default": "SUBTITLE"
      },
      {
        "key": "accent",
        "label": "Outline colour",
        "type": "color",
        "default": "#0f9d58"
      },
      {
        "key": "t",
        "label": "Title colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "mk",
        "label": "Quote marks colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "st",
        "label": "Subtitle colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "layout",
        "label": "Layout",
        "type": "select",
        "default": "full",
        "options": [
          {
            "value": "full",
            "label": "Full screen (centred)"
          },
          {
            "value": "lower",
            "label": "Lower third"
          }
        ]
      },
      {
        "key": "fit",
        "label": "Size (full screen)",
        "type": "select",
        "default": "0.76",
        "options": [
          {
            "value": "0.6",
            "label": "Medium"
          },
          {
            "value": "0.76",
            "label": "Large"
          },
          {
            "value": "0.9",
            "label": "Extra large"
          }
        ]
      }
    ],
    "html": "\n<div class=\"q8\" data-pkg-layout=\"{{layout}}\" data-pkg-fit=\"{{fit}}\">\n  <div class=\"q8-row\">\n    <div class=\"q8-o\"><svg viewBox=\"0 0 100 80\" fill=\"currentColor\" class=\"mk-flip\"><path d=\"M6 0h38v38c0 22-12 38-34 42l-4-12c11-4 16-12 16-22H6z\"/><path d=\"M56 0h38v38c0 22-12 38-34 42l-4-12c11-4 16-12 16-22H56z\"/></svg></div>\n    <div class=\"q8-pill\"><span>{{title|chars}}</span></div>\n    <div class=\"q8-c\"><svg viewBox=\"0 0 100 80\" fill=\"currentColor\"><path d=\"M6 0h38v38c0 22-12 38-34 42l-4-12c11-4 16-12 16-22H6z\"/><path d=\"M56 0h38v38c0 22-12 38-34 42l-4-12c11-4 16-12 16-22H56z\"/></svg></div>\n  </div>\n  {{#sub}}<div class=\"q8-sub\">{{sub}}</div>{{/sub}}\n</div>",
    "css": "\n.q8{position:relative;width:max-content;display:flex;flex-direction:column;align-items:center}\n.q8-row{position:relative;display:flex;align-items:center;gap:12px}\n.q8-o,.q8-c{width:56px;color:var(--mk)}\n.q8-o{align-self:flex-start;margin-top:-14px}\n.q8-c{align-self:flex-end;margin-bottom:-16px}\n.q8-o svg,.q8-c svg{display:block;width:100%}\n.q8-pill{padding:16px 40px 15px;border:3px solid var(--accent);border-radius:10px;background:rgba(0,0,0,.25)}\n.q8-pill span{display:block;font:800 41px/1 Montserrat,Arial,sans-serif;color:var(--t);text-transform:uppercase;white-space:nowrap}\n.q8-pill .w,.q8-pill .ch{display:inline-block}\n.q8-sub{margin-top:10px;font:600 22px/1 Montserrat,Arial,sans-serif;color:var(--st);letter-spacing:.14em;text-transform:uppercase;white-space:nowrap;opacity:.9}\n.mk-flip{transform:scale(-1,-1)}\n",
    "animation": {
      "in": [
        {
          "sel": ".q8-pill",
          "from": {
            "scaleX": 0,
            "opacity": 0,
            "transformOrigin": "50% 50%"
          },
          "to": {
            "scaleX": 1,
            "opacity": 1
          },
          "at": 0,
          "d": 0.55,
          "e": "expo.out"
        },
        {
          "sel": ".q8-o",
          "from": {
            "x": 80,
            "opacity": 0
          },
          "to": {
            "x": 0,
            "opacity": 1
          },
          "at": 0.2,
          "d": 0.5,
          "e": "back.out(1.6)"
        },
        {
          "sel": ".q8-c",
          "from": {
            "x": -80,
            "opacity": 0
          },
          "to": {
            "x": 0,
            "opacity": 1
          },
          "at": 0.2,
          "d": 0.5,
          "e": "back.out(1.6)"
        },
        {
          "sel": ".q8-pill .ch",
          "from": {
            "opacity": 0,
            "scale": 0.3
          },
          "to": {
            "opacity": 1,
            "scale": 1
          },
          "at": 0.35,
          "d": 0.4,
          "e": "back.out(2)",
          "s": 0.03,
          "sa": 0.5
        },
        [
          ".q8-sub",
          "up",
          0.7,
          {
            "d": 0.45
          }
        ]
      ],
      "out": [
        {
          "sel": ".q8-sub",
          "to": {
            "opacity": 0,
            "y": 10
          },
          "at": 0,
          "d": 0.2
        },
        {
          "sel": ".q8-pill .ch",
          "to": {
            "opacity": 0,
            "scale": 0.3
          },
          "at": 0,
          "d": 0.25,
          "e": "power2.in",
          "s": 0.015,
          "sa": 0.25,
          "fromEnd": true
        },
        {
          "sel": ".q8-o",
          "to": {
            "x": 80,
            "opacity": 0
          },
          "at": 0.2,
          "d": 0.3,
          "e": "power2.in"
        },
        {
          "sel": ".q8-c",
          "to": {
            "x": -80,
            "opacity": 0
          },
          "at": 0.2,
          "d": 0.3,
          "e": "power2.in"
        },
        {
          "sel": ".q8-pill",
          "to": {
            "scaleX": 0,
            "opacity": 0
          },
          "at": 0.3,
          "d": 0.4,
          "e": "expo.in"
        }
      ]
    }
  },
  {
    "format": "mce-graphic@1",
    "version": 3,
    "id": "giving-accounts-board",
    "name": "Giving Accounts Board",
    "category": "giving",
    "color": "#6e1116",
    "hold": 0,
    "description": "Fullscreen board for bank transfer giving: a gold title plaque, up to six banks in two columns with logo, bank name, what the account is for and account number, and the account name on a white panel at the bottom. The plaque opens from the centre, accounts drop in one by one and the bottom panel rises",
    "placement": {
      "x": 0,
      "y": 0,
      "scale": 1
    },
    "fields": [
      {
        "key": "title",
        "label": "Title",
        "type": "text",
        "default": "WAYS TO GIVE"
      },
      {
        "key": "bank1",
        "label": "Account 1 – bank name (left column; leave empty to hide)",
        "type": "text",
        "default": "BANK NAME"
      },
      {
        "key": "purpose1",
        "label": "Account 1 – what it is for, e.g. Tithe and offering (optional)",
        "type": "text",
        "default": ""
      },
      {
        "key": "num1",
        "label": "Account 1 – account number",
        "type": "text",
        "default": "000 000 0000"
      },
      {
        "key": "logo1",
        "label": "Account 1 – bank logo (optional)",
        "type": "image",
        "default": ""
      },
      {
        "key": "bank2",
        "label": "Account 2 – bank name (right column; leave empty to hide)",
        "type": "text",
        "default": "BANK NAME"
      },
      {
        "key": "purpose2",
        "label": "Account 2 – what it is for, e.g. Tithe and offering (optional)",
        "type": "text",
        "default": ""
      },
      {
        "key": "num2",
        "label": "Account 2 – account number",
        "type": "text",
        "default": "000 000 0000"
      },
      {
        "key": "logo2",
        "label": "Account 2 – bank logo (optional)",
        "type": "image",
        "default": ""
      },
      {
        "key": "bank3",
        "label": "Account 3 – bank name (left column; leave empty to hide)",
        "type": "text",
        "default": "BANK NAME"
      },
      {
        "key": "purpose3",
        "label": "Account 3 – what it is for, e.g. Tithe and offering (optional)",
        "type": "text",
        "default": ""
      },
      {
        "key": "num3",
        "label": "Account 3 – account number",
        "type": "text",
        "default": "000 000 0000"
      },
      {
        "key": "logo3",
        "label": "Account 3 – bank logo (optional)",
        "type": "image",
        "default": ""
      },
      {
        "key": "bank4",
        "label": "Account 4 – bank name (right column; leave empty to hide)",
        "type": "text",
        "default": "BANK NAME"
      },
      {
        "key": "purpose4",
        "label": "Account 4 – what it is for, e.g. Tithe and offering (optional)",
        "type": "text",
        "default": ""
      },
      {
        "key": "num4",
        "label": "Account 4 – account number",
        "type": "text",
        "default": "000 000 0000"
      },
      {
        "key": "logo4",
        "label": "Account 4 – bank logo (optional)",
        "type": "image",
        "default": ""
      },
      {
        "key": "bank5",
        "label": "Account 5 – bank name (left column; leave empty to hide)",
        "type": "text",
        "default": "BANK NAME"
      },
      {
        "key": "purpose5",
        "label": "Account 5 – what it is for, e.g. Tithe and offering (optional)",
        "type": "text",
        "default": ""
      },
      {
        "key": "num5",
        "label": "Account 5 – account number",
        "type": "text",
        "default": "000 000 0000"
      },
      {
        "key": "logo5",
        "label": "Account 5 – bank logo (optional)",
        "type": "image",
        "default": ""
      },
      {
        "key": "bank6",
        "label": "Account 6 – bank name (right column; leave empty to hide)",
        "type": "text",
        "default": "BANK NAME"
      },
      {
        "key": "purpose6",
        "label": "Account 6 – what it is for, e.g. Tithe and offering (optional)",
        "type": "text",
        "default": ""
      },
      {
        "key": "num6",
        "label": "Account 6 – account number",
        "type": "text",
        "default": "000 000 0000"
      },
      {
        "key": "logo6",
        "label": "Account 6 – bank logo (optional)",
        "type": "image",
        "default": ""
      },
      {
        "key": "footer",
        "label": "Bottom line (leave empty to hide)",
        "type": "text",
        "default": "ACCOUNT NAME: YOUR CHURCH NAME"
      },
      {
        "key": "logo",
        "label": "Church logo, top-left (optional)",
        "type": "image",
        "default": ""
      },
      {
        "key": "bg",
        "label": "Background colour",
        "type": "color",
        "default": "#6e1116",
        "shades": true
      },
      {
        "key": "plaque",
        "label": "Title plaque colour",
        "type": "color",
        "default": "#f2dc9b",
        "shades": true
      },
      {
        "key": "plaquet",
        "label": "Title colour",
        "type": "color",
        "default": "#5b0c10"
      },
      {
        "key": "t",
        "label": "Bank name colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "nt",
        "label": "Account number colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "tile",
        "label": "Logo tile colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "ic",
        "label": "Logo placeholder icon colour",
        "type": "color",
        "default": "#6e1116"
      },
      {
        "key": "foot",
        "label": "Bottom panel colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "foott",
        "label": "Bottom text colour",
        "type": "color",
        "default": "#4a0b0e"
      }
    ],
    "html": "\n<div class=\"gb\">\n  <div class=\"gb-bg pkg-fullscreen\"><i class=\"gb-glow\"></i></div>\n  {{#logo}}<div class=\"gb-church\">{{image:logo}}</div>{{/logo}}\n  <div class=\"gb-plaque\"><i class=\"gb-shine\"></i><i class=\"gb-dot\"></i><span class=\"gb-title\">{{title|chars}}</span><i class=\"gb-dot\"></i></div>\n  <div class=\"gb-grid\">\n    {{#bank1}}<div class=\"gb-e\"><div class=\"gb-h\"><span class=\"gb-logo\">{{icon=bank}}{{image:logo1}}</span><span class=\"gb-tx\"><span class=\"gb-name\">{{bank1|br}}</span><span class=\"gb-for\">{{purpose1|br}}</span></span></div><div class=\"gb-nr\"><div class=\"gb-num\">{{num1}}</div></div></div>{{/bank1}}\n    {{#bank2}}<div class=\"gb-e\"><div class=\"gb-h\"><span class=\"gb-logo\">{{icon=bank}}{{image:logo2}}</span><span class=\"gb-tx\"><span class=\"gb-name\">{{bank2|br}}</span><span class=\"gb-for\">{{purpose2|br}}</span></span></div><div class=\"gb-nr\"><div class=\"gb-num\">{{num2}}</div></div></div>{{/bank2}}\n    {{#bank3}}<div class=\"gb-e\"><div class=\"gb-h\"><span class=\"gb-logo\">{{icon=bank}}{{image:logo3}}</span><span class=\"gb-tx\"><span class=\"gb-name\">{{bank3|br}}</span><span class=\"gb-for\">{{purpose3|br}}</span></span></div><div class=\"gb-nr\"><div class=\"gb-num\">{{num3}}</div></div></div>{{/bank3}}\n    {{#bank4}}<div class=\"gb-e\"><div class=\"gb-h\"><span class=\"gb-logo\">{{icon=bank}}{{image:logo4}}</span><span class=\"gb-tx\"><span class=\"gb-name\">{{bank4|br}}</span><span class=\"gb-for\">{{purpose4|br}}</span></span></div><div class=\"gb-nr\"><div class=\"gb-num\">{{num4}}</div></div></div>{{/bank4}}\n    {{#bank5}}<div class=\"gb-e\"><div class=\"gb-h\"><span class=\"gb-logo\">{{icon=bank}}{{image:logo5}}</span><span class=\"gb-tx\"><span class=\"gb-name\">{{bank5|br}}</span><span class=\"gb-for\">{{purpose5|br}}</span></span></div><div class=\"gb-nr\"><div class=\"gb-num\">{{num5}}</div></div></div>{{/bank5}}\n    {{#bank6}}<div class=\"gb-e\"><div class=\"gb-h\"><span class=\"gb-logo\">{{icon=bank}}{{image:logo6}}</span><span class=\"gb-tx\"><span class=\"gb-name\">{{bank6|br}}</span><span class=\"gb-for\">{{purpose6|br}}</span></span></div><div class=\"gb-nr\"><div class=\"gb-num\">{{num6}}</div></div></div>{{/bank6}}\n    <i class=\"gb-div\"></i>\n  </div>\n  {{#footer}}<div class=\"gb-foot\"><span>{{footer}}</span></div>{{/footer}}\n</div>",
    "css": "\n.gb{position:relative;width:1920px;height:1080px;display:flex;flex-direction:column;align-items:center}\n.gb-bg{position:absolute;inset:0;overflow:hidden;background:radial-gradient(ellipse 70% 60% at 50% 18%,var(--bg-l) 0%,var(--bg) 45%,var(--bg-d) 100%)}\n.gb-glow{position:absolute;left:-20%;top:-30%;width:70%;height:90%;background:radial-gradient(closest-side,rgba(255,180,140,.16),rgba(255,180,140,0));transform:translateX(0)}\n.gb-church{position:absolute;left:56px;top:46px;width:200px;height:120px;display:flex;align-items:flex-start}\n.gb-church .pkg-img{max-height:120px;max-width:200px}\n.gb-plaque{position:relative;flex:none;max-width:1400px;overflow:hidden;margin-top:58px;display:flex;align-items:center;gap:34px;padding:18px 54px 16px;background:linear-gradient(180deg,var(--plaque-l) 0%,var(--plaque) 45%,var(--plaque-d) 140%);clip-path:polygon(16px 0,calc(100% - 16px) 0,100% 16px,100% calc(100% - 16px),calc(100% - 16px) 100%,16px 100%,0 calc(100% - 16px),0 16px);box-shadow:0 10px 30px rgba(0,0,0,.35)}\n.gb-shine{position:absolute;top:0;bottom:0;left:0;width:14%;background:linear-gradient(100deg,transparent,rgba(255,255,255,.55),transparent);transform:translateX(-150%)}\n.gb-dot{position:relative;display:block;width:14px;height:14px;border-radius:50%;background:var(--plaquet)}\n.gb-title{position:relative;font:700 92px/1 Tinos,'Times New Roman',serif;color:var(--plaquet);letter-spacing:.01em;text-transform:uppercase;text-align:center;white-space:normal}\n.gb-title .w,.gb-title .ch{display:inline-block}\n.gb-grid{position:relative;flex:1;width:1560px;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);column-gap:56px;align-content:center;align-items:end;row-gap:46px;padding:20px 0 30px}\n.gb-div{position:absolute;left:50%;top:56px;bottom:62px;width:3px;margin-left:-1.5px;background:linear-gradient(180deg,rgba(255,255,255,0),rgba(255,255,255,.75) 12%,rgba(255,255,255,.75) 88%,rgba(255,255,255,0))}\n.gb-e{display:flex;flex-direction:column;align-items:center;min-width:0}\n.gb-e:only-of-type{grid-column:1/-1;align-self:center}\n.gb-e:only-of-type~.gb-div{display:none}\n/* Two accounts: one row, so each gets a bigger logo and number. font-size needs !important: the package runtime makes font shorthands !important. */\n.gb-e:first-of-type:nth-last-of-type(2) .gb-logo,.gb-e:nth-of-type(2):last-of-type .gb-logo{width:132px;height:132px;border-radius:16px}\n.gb-e:first-of-type:nth-last-of-type(2) .gb-logo .ic,.gb-e:nth-of-type(2):last-of-type .gb-logo .ic{width:80px;height:80px}\n.gb-e:first-of-type:nth-last-of-type(2) .gb-name,.gb-e:nth-of-type(2):last-of-type .gb-name{font-size:52px !important}\n.gb-e:first-of-type:nth-last-of-type(2) .gb-num,.gb-e:nth-of-type(2):last-of-type .gb-num{font-size:98px !important}\n/* One account: about three times the logo and a much bigger number, filling the board. */\n.gb-e:only-of-type .gb-h{gap:40px}\n.gb-e:only-of-type .gb-logo{width:228px;height:228px;border-radius:28px;box-shadow:0 10px 30px rgba(0,0,0,.35)}\n.gb-e:only-of-type .gb-logo .ic{width:138px;height:138px}\n.gb-e:only-of-type .gb-name{font-size:84px !important}\n.gb-e:only-of-type .gb-for{font-size:52px !important}\n.gb-e:only-of-type .gb-nr{margin-top:30px}\n.gb-e:only-of-type .gb-num{font-size:168px !important}\n/* Five or six accounts: three rows, so everything is a little smaller to leave room for wrapped names. */\n.gb-e:first-of-type:nth-last-of-type(n+5) .gb-name,.gb-e:first-of-type:nth-last-of-type(n+5)~.gb-e .gb-name{font-size:38px !important}\n.gb-e:first-of-type:nth-last-of-type(n+5) .gb-for,.gb-e:first-of-type:nth-last-of-type(n+5)~.gb-e .gb-for{font-size:28px !important;margin-top:4px}\n.gb-e:first-of-type:nth-last-of-type(n+5) .gb-num,.gb-e:first-of-type:nth-last-of-type(n+5)~.gb-e .gb-num{font-size:76px !important}\n.gb-e:first-of-type:nth-last-of-type(n+5) .gb-nr,.gb-e:first-of-type:nth-last-of-type(n+5)~.gb-e .gb-nr{margin-top:8px}\n.gb-e:first-of-type:nth-last-of-type(n+5) .gb-logo,.gb-e:first-of-type:nth-last-of-type(n+5)~.gb-e .gb-logo{width:84px;height:84px}\n.gb-h{display:flex;align-items:center;gap:20px;max-width:100%}\n.gb-tx{display:block;min-width:0}\n.gb-logo{position:relative;flex:none;width:92px;height:92px;border-radius:10px;overflow:hidden;background:var(--tile);color:var(--ic);display:flex;align-items:center;justify-content:center;box-shadow:0 4px 12px rgba(0,0,0,.3)}\n.gb-logo .ic{width:56px;height:56px}\n.gb-logo .pkg-img{position:absolute;inset:0;width:100%;height:100%;max-width:none;max-height:none;object-fit:contain;padding:6%;box-sizing:border-box;background:var(--tile)}\n.gb-name{display:block;text-wrap:balance;font:700 50px/1.08 Montserrat,Arial,sans-serif;color:var(--t);text-transform:uppercase;white-space:normal;overflow-wrap:break-word}\n.gb-for{display:block;text-wrap:balance;margin-top:8px;font:700 34px/1.12 Montserrat,Arial,sans-serif;color:var(--t);opacity:.85;text-transform:uppercase;white-space:normal;overflow-wrap:break-word}\n.gb-for:empty{display:none}\n.gb-nr{overflow:hidden;max-width:100%;margin-top:14px;padding:0 8px}\n.gb-num{font:900 92px/1.05 Montserrat,Arial,sans-serif;color:var(--nt);letter-spacing:.01em;text-align:center;white-space:normal;overflow-wrap:anywhere;text-shadow:0 4px 14px rgba(0,0,0,.35)}\n.gb-foot{position:relative;flex:none;width:1560px;padding:30px 40px 34px;background:var(--foot);border-radius:46px 46px 0 0;text-align:center;box-shadow:0 -8px 30px rgba(0,0,0,.25)}\n.gb-foot span{display:block;font:800 42px/1.12 Montserrat,Arial,sans-serif;color:var(--foott);text-transform:uppercase;white-space:normal;overflow-wrap:break-word}\n",
    "animation": {
      "in": [
        [
          ".gb-bg",
          "fade",
          0,
          {
            "d": 0.6
          }
        ],
        [
          ".gb-church",
          "fade",
          0.3,
          {
            "d": 0.6
          }
        ],
        {
          "sel": ".gb-plaque",
          "from": {
            "scaleX": 0,
            "opacity": 0,
            "transformOrigin": "50% 50%"
          },
          "to": {
            "scaleX": 1,
            "opacity": 1
          },
          "at": 0.15,
          "d": 0.6,
          "e": "expo.out"
        },
        [
          ".gb-dot",
          "pop",
          0.45,
          {
            "d": 0.4
          }
        ],
        {
          "sel": ".gb-title .ch",
          "from": {
            "opacity": 0,
            "y": 18
          },
          "to": {
            "opacity": 1,
            "y": 0
          },
          "at": 0.35,
          "d": 0.45,
          "e": "power3.out",
          "s": 0.03,
          "sa": 0.45
        },
        {
          "sel": ".gb-div",
          "from": {
            "scaleY": 0,
            "transformOrigin": "50% 0%"
          },
          "to": {
            "scaleY": 1
          },
          "at": 0.5,
          "d": 0.8,
          "e": "power3.inOut"
        },
        {
          "sel": ".gb-logo",
          "from": {
            "scale": 0,
            "opacity": 0,
            "transformOrigin": "50% 50%"
          },
          "to": {
            "scale": 1,
            "opacity": 1
          },
          "at": 0.6,
          "d": 0.45,
          "e": "back.out(2)",
          "s": 0.1
        },
        {
          "sel": ".gb-name",
          "from": {
            "x": -24,
            "opacity": 0
          },
          "to": {
            "x": 0,
            "opacity": 1
          },
          "at": 0.65,
          "d": 0.45,
          "e": "power3.out",
          "s": 0.1
        },
        {
          "sel": ".gb-for",
          "from": {
            "x": -24,
            "opacity": 0
          },
          "to": {
            "x": 0,
            "opacity": 0.85
          },
          "at": 0.72,
          "d": 0.45,
          "e": "power3.out",
          "s": 0.1
        },
        {
          "sel": ".gb-num",
          "from": {
            "yPercent": 105
          },
          "to": {
            "yPercent": 0
          },
          "at": 0.75,
          "d": 0.55,
          "e": "expo.out",
          "s": 0.1
        },
        {
          "sel": ".gb-foot",
          "from": {
            "yPercent": 110
          },
          "to": {
            "yPercent": 0
          },
          "at": 1,
          "d": 0.6,
          "e": "expo.out"
        },
        [
          ".gb-foot span",
          "fade",
          1.25,
          {
            "d": 0.4
          }
        ]
      ],
      "out": [
        {
          "sel": ".gb-foot",
          "to": {
            "yPercent": 110
          },
          "at": 0,
          "d": 0.4,
          "e": "power2.in"
        },
        {
          "sel": ".gb-num",
          "to": {
            "yPercent": -105
          },
          "at": 0,
          "d": 0.3,
          "e": "power2.in",
          "s": 0.05,
          "fromEnd": true
        },
        {
          "sel": ".gb-name, .gb-for, .gb-logo",
          "to": {
            "opacity": 0
          },
          "at": 0.1,
          "d": 0.25,
          "s": 0.03,
          "fromEnd": true
        },
        {
          "sel": ".gb-div",
          "to": {
            "scaleY": 0
          },
          "at": 0.2,
          "d": 0.4,
          "e": "power2.in"
        },
        {
          "sel": ".gb-title .ch, .gb-dot",
          "to": {
            "opacity": 0
          },
          "at": 0.2,
          "d": 0.2,
          "s": 0.01
        },
        {
          "sel": ".gb-plaque",
          "to": {
            "scaleX": 0,
            "opacity": 0
          },
          "at": 0.35,
          "d": 0.4,
          "e": "expo.in"
        },
        {
          "sel": ".gb-church",
          "to": {
            "opacity": 0
          },
          "at": 0.4,
          "d": 0.3
        },
        {
          "sel": ".gb-bg",
          "to": {
            "opacity": 0
          },
          "at": 0.6,
          "d": 0.45
        }
      ],
      "ambient": [
        {
          "sel": ".gb-shine",
          "from": {
            "xPercent": -150
          },
          "to": {
            "xPercent": 800
          },
          "d": 1.6,
          "e": "power2.inOut",
          "repeat": -1,
          "repeatDelay": 4
        },
        {
          "sel": ".gb-glow",
          "to": {
            "x": 700,
            "y": 160
          },
          "d": 9,
          "yoyo": true,
          "e": "sine.inOut"
        }
      ]
    }
  },
  {
    "format": "mce-graphic@1",
    "version": 1,
    "category": "quotes",
    "hold": 0,
    "placement": {
      "x": 120,
      "y": 760,
      "scale": 1
    },
    "id": "quote-highlight-card",
    "name": "Quote · Highlight Card",
    "color": "#1d4ed8",
    "description": "A clean quote card with inline colour highlights: wrap a word in *asterisks* to make it stand out, or *[#hex]word* to give it its own colour — same markup as the Scripture overlays. A speaker name sits below.",
    "fields": [
      {
        "key": "quote",
        "label": "Quote (wrap words in *asterisks*, or *[#hex]word* for a colour; Enter = new line)",
        "type": "text",
        "default": "This is the day *the Lord* has made; let us *rejoice* and be glad in it.",
        "multiline": true
      },
      {
        "key": "speaker",
        "label": "Speaker",
        "type": "text",
        "default": "Pastor Firstname Lastname"
      },
      {
        "key": "accent",
        "label": "Accent colour",
        "type": "color",
        "default": "#1d4ed8",
        "shades": true
      },
      {
        "key": "t",
        "label": "Quote colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "sp",
        "label": "Speaker colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "layout",
        "label": "Layout",
        "type": "select",
        "default": "lower",
        "options": [
          {
            "value": "full",
            "label": "Full screen (centred)"
          },
          {
            "value": "lower",
            "label": "Lower third"
          }
        ]
      },
      {
        "key": "fit",
        "label": "Size (full screen)",
        "type": "select",
        "default": "0.76",
        "options": [
          {
            "value": "0.6",
            "label": "Medium"
          },
          {
            "value": "0.76",
            "label": "Large"
          },
          {
            "value": "0.9",
            "label": "Extra large"
          }
        ]
      }
    ],
    "html": "\n<div class=\"qh\" data-pkg-layout=\"{{layout}}\" data-pkg-fit=\"{{fit}}\">\n  <i class=\"qh-bar\"></i>\n  <div class=\"qh-body\">\n    <div class=\"qh-mk\">&ldquo;</div>\n    <p class=\"qh-t\">{{quote|rich}}</p>\n    {{#speaker}}<div class=\"qh-sp\">{{speaker}}</div>{{/speaker}}\n  </div>\n</div>",
    "css": "\n.qh{position:relative;display:flex;align-items:stretch;width:max-content;max-width:1200px;background:rgba(10,12,18,.72);border-radius:4px;overflow:hidden;box-shadow:0 16px 36px rgba(0,0,0,.4)}\n.qh-bar{flex:none;width:10px;background:linear-gradient(180deg,var(--accent-l,var(--accent)),var(--accent))}\n.qh-body{position:relative;padding:26px 36px 24px}\n.qh-mk{font:900 54px/.6 Montserrat,Arial,sans-serif;color:var(--accent);margin-bottom:10px}\n.qh-t{font:600 38px/1.32 Montserrat,Arial,sans-serif;color:var(--t);white-space:normal;max-width:1000px}\n.qh-t .hl{color:var(--accent);font-weight:800}\n.qh-sp{margin-top:14px;font:800 26px/1 Montserrat,Arial,sans-serif;color:var(--sp);text-transform:uppercase;letter-spacing:.04em}\n",
    "animation": {
      "in": [
        [
          ".qh-bar",
          "slideUp",
          0,
          {
            "d": 0.4
          }
        ],
        [
          ".qh-mk",
          "down",
          0.1,
          {
            "d": 0.4
          }
        ],
        [
          ".qh-t",
          "up",
          0.2,
          {
            "d": 0.55
          }
        ],
        [
          ".qh-sp",
          "up",
          0.4,
          {
            "d": 0.45
          }
        ]
      ],
      "out": [
        {
          "sel": ".qh-sp",
          "to": {
            "y": -12,
            "opacity": 0
          },
          "at": 0,
          "d": 0.25,
          "e": "power2.in"
        },
        {
          "sel": ".qh-t",
          "to": {
            "y": -12,
            "opacity": 0
          },
          "at": 0.08,
          "d": 0.28,
          "e": "power2.in"
        },
        {
          "sel": ".qh-mk",
          "to": {
            "opacity": 0
          },
          "at": 0.2,
          "d": 0.25
        },
        {
          "sel": ".qh-bar",
          "to": {
            "scaleY": 0
          },
          "at": 0.3,
          "d": 0.3,
          "e": "power2.in"
        }
      ]
    }
  },
  {
    "format": "mce-graphic@1",
    "id": "sermon-portrait-card",
    "version": 1,
    "name": "Sermon Quote · Portrait Card",
    "category": "quotes",
    "description": "Full-screen sermon quote: a warm card with the speaker's round photo on top, the quote with *emphasised* words in the highlight colour, and the name below.",
    "color": "#3b2a24",
    "hold": 0,
    "placement": {
      "x": 0,
      "y": 0,
      "scale": 1
    },
    "fields": [
      {
        "key": "quote",
        "label": "Quote (wrap words in *asterisks* to make them stand out; Enter = new line)",
        "type": "text",
        "default": "Your *tomorrow* is not cancelled. The God who started this good work will *finish what He began* in you.",
        "multiline": true
      },
      {
        "key": "ref",
        "label": "Scripture reference (optional)",
        "type": "text",
        "default": "(Phil. 1:6)"
      },
      {
        "key": "name",
        "label": "Speaker",
        "type": "text",
        "default": "Pastor Firstname Lastname"
      },
      {
        "key": "photo",
        "label": "Speaker photo (optional)",
        "type": "image",
        "default": ""
      },
      {
        "key": "size",
        "label": "Text size",
        "type": "select",
        "default": "m",
        "options": [
          {
            "value": "s",
            "label": "Small"
          },
          {
            "value": "m",
            "label": "Medium"
          },
          {
            "value": "l",
            "label": "Large"
          },
          {
            "value": "xl",
            "label": "Extra large"
          }
        ]
      },
      {
        "key": "bg",
        "label": "Card colour",
        "type": "color",
        "default": "#3b2a24"
      },
      {
        "key": "hl",
        "label": "Highlight colour (*words*)",
        "type": "color",
        "default": "#f4a52a"
      }
    ],
    "animation": {
      "in": [
        [
          ".sq-card",
          "fade",
          0,
          {
            "d": 0.5
          }
        ],
        [
          ".sq-photo",
          "pop",
          0.2,
          {
            "d": 0.5
          }
        ],
        [
          ".sq-mark",
          "up",
          0.3,
          {
            "d": 0.5
          }
        ],
        [
          ".sq-quote",
          "up",
          0.4,
          {
            "d": 0.7
          }
        ],
        [
          ".sq-name",
          "up",
          0.6,
          {
            "d": 0.6
          }
        ]
      ]
    },
    "css": ".sq{position:relative;width:1920px;height:1080px;overflow:hidden;font-family:Montserrat,'Segoe UI',Arial,sans-serif}\n.sq .hl{color:var(--hl);font-weight:800}\n.sq .sq-ref{color:var(--hl);font-weight:800}\n.sq p{margin:0}\n.sq .pkg-img{display:block;width:100%;height:100%;object-fit:cover}\n\n.sq-a{background:#f6f4f1}\n.sq-a::before{content:\"\";position:absolute;inset:0;opacity:.55;background-image:radial-gradient(circle at 30% 30%,transparent 38px,#e7e2dc 39px,#e7e2dc 46px,transparent 47px);background-size:150px 150px}\n.sq-a .sq-card{position:absolute;left:220px;right:220px;top:140px;bottom:70px;background:var(--bg);border-radius:56px;box-shadow:0 30px 70px rgba(30,20,10,.28);padding:60px 130px;display:flex;flex-direction:column;justify-content:center;gap:22px}\n.sq-a.has-photo .sq-card{top:230px;padding-top:160px}\n.sq-a .sq-mark{font:900 180px/.55 Montserrat,Arial,sans-serif;color:#fff;height:80px}\n.sq-a .sq-photo{position:absolute;left:50%;top:70px;width:330px;height:330px;margin-left:-165px;border-radius:50%;border:16px solid #fff;overflow:hidden;background:var(--hl);box-shadow:0 18px 40px rgba(0,0,0,.25);z-index:2}\n.sq-a .sq-quote{color:#fff;font-weight:600;line-height:1.35;text-align:left;text-wrap:pretty;font-size:54px}\n.sq-sz-s.sq-a .sq-quote{font-size:44px}.sq-sz-l.sq-a .sq-quote{font-size:62px}.sq-sz-xl.sq-a .sq-quote{font-size:72px}\n.sq-a .sq-ref{display:block;font-size:.8em;margin-top:18px}\n.sq-a .sq-name{color:#fff;font:800 50px Montserrat,Arial,sans-serif;text-align:center;letter-spacing:.01em}\n",
    "html": "<div class=\"sq sq-a sq-sz-{{size}} pkg-fullscreen {{#photo}}has-photo{{/photo}}\">\n  <div class=\"sq-card\"><div class=\"sq-mark\">&ldquo;</div>\n    <p class=\"sq-quote\">{{quote|rich}}{{#ref}}<span class=\"sq-ref\">{{ref}}</span>{{/ref}}</p>\n    {{#name}}<div class=\"sq-name\">~{{name}}~</div>{{/name}}</div>\n  {{#photo}}<div class=\"sq-photo\">{{image:photo}}</div>{{/photo}}\n</div>"
  },
  {
    "format": "mce-graphic@1",
    "id": "sermon-clean-panel",
    "version": 1,
    "name": "Sermon Quote · Clean Panel",
    "category": "quotes",
    "description": "Full-screen sermon quote on a white panel over a colour field, with an optional round photo and social handle. *Asterisk* words use the highlight colour.",
    "color": "#0f2470",
    "hold": 0,
    "placement": {
      "x": 0,
      "y": 0,
      "scale": 1
    },
    "fields": [
      {
        "key": "quote",
        "label": "Quote (wrap words in *asterisks* to make them stand out; Enter = new line)",
        "type": "text",
        "default": "Your *tomorrow* is not cancelled. The God who started this good work will *finish what He began* in you.",
        "multiline": true
      },
      {
        "key": "ref",
        "label": "Scripture reference (optional)",
        "type": "text",
        "default": "(Phil. 1:6)"
      },
      {
        "key": "name",
        "label": "Speaker",
        "type": "text",
        "default": "Pastor Firstname Lastname"
      },
      {
        "key": "handle",
        "label": "Social handle (optional)",
        "type": "text",
        "default": "@yourchurchmedia"
      },
      {
        "key": "photo",
        "label": "Speaker photo (optional)",
        "type": "image",
        "default": ""
      },
      {
        "key": "size",
        "label": "Text size",
        "type": "select",
        "default": "m",
        "options": [
          {
            "value": "s",
            "label": "Small"
          },
          {
            "value": "m",
            "label": "Medium"
          },
          {
            "value": "l",
            "label": "Large"
          },
          {
            "value": "xl",
            "label": "Extra large"
          }
        ]
      },
      {
        "key": "bg",
        "label": "Background colour",
        "type": "color",
        "default": "#0f2470",
        "shades": true
      },
      {
        "key": "hl",
        "label": "Highlight colour (*words*)",
        "type": "color",
        "default": "#e0362c"
      }
    ],
    "animation": {
      "in": [
        [
          ".sq-panel",
          "fade",
          0,
          {
            "d": 0.5
          }
        ],
        [
          ".sq-photo",
          "pop",
          0.2,
          {
            "d": 0.5
          }
        ],
        [
          ".sq-quote",
          "up",
          0.3,
          {
            "d": 0.7
          }
        ],
        [
          ".sq-name",
          "up",
          0.5,
          {
            "d": 0.6
          }
        ],
        [
          ".sq-foot",
          "up",
          0.7,
          {
            "d": 0.6
          }
        ]
      ]
    },
    "css": ".sq{position:relative;width:1920px;height:1080px;overflow:hidden;font-family:Montserrat,'Segoe UI',Arial,sans-serif}\n.sq .hl{color:var(--hl);font-weight:800}\n.sq .sq-ref{color:var(--hl);font-weight:800}\n.sq p{margin:0}\n.sq .pkg-img{display:block;width:100%;height:100%;object-fit:cover}\n\n.sq-b{background:radial-gradient(120% 90% at 50% 0%,var(--bg-l) 0%,var(--bg) 70%)}\n.sq-b .sq-panel{position:absolute;left:330px;right:330px;top:150px;bottom:240px;background:#fff;border-radius:48px;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:70px 110px;gap:46px;box-shadow:0 30px 80px rgba(0,0,30,.35)}\n.sq-b .sq-quote{color:var(--bg);font:700 70px/1.22 Montserrat,Arial,sans-serif;text-align:center;text-wrap:balance}\n.sq-sz-s.sq-b .sq-quote{font-size:56px}.sq-sz-m.sq-b .sq-quote{font-size:64px}.sq-sz-xl.sq-b .sq-quote{font-size:82px}\n.sq-b .sq-ref{display:block;font-size:.72em;margin-top:16px}\n.sq-b .sq-name{display:flex;align-items:center;gap:30px;color:#1b1b1f;font:700 48px Montserrat,Arial,sans-serif}\n.sq-b .sq-name::before,.sq-b .sq-name::after{content:\"\";border:18px solid transparent}\n.sq-b .sq-name::before{border-right:26px solid #1b1b1f;border-left:0}\n.sq-b .sq-name::after{border-left:26px solid #1b1b1f;border-right:0}\n.sq-b .sq-photo{position:absolute;left:180px;top:120px;width:200px;height:200px;border-radius:50%;border:10px solid #fff;overflow:hidden;background:var(--hl);z-index:2}\n.sq-b .sq-foot{position:absolute;left:0;right:0;bottom:120px;text-align:center;color:var(--hl);font:700 40px Montserrat,Arial,sans-serif;letter-spacing:.02em}\n",
    "html": "<div class=\"sq sq-b sq-sz-{{size}} pkg-fullscreen\">\n  {{#photo}}<div class=\"sq-photo\">{{image:photo}}</div>{{/photo}}\n  <div class=\"sq-panel\"><p class=\"sq-quote\">{{quote|rich}}{{#ref}}<span class=\"sq-ref\">{{ref}}</span>{{/ref}}</p>\n    {{#name}}<div class=\"sq-name\">{{name}}</div>{{/name}}</div>\n  {{#handle}}<div class=\"sq-foot\">{{handle}}</div>{{/handle}}\n</div>"
  },
  {
    "format": "mce-graphic@1",
    "id": "sermon-scripture-highlight",
    "version": 1,
    "name": "Sermon Quote · Scripture Highlight",
    "category": "quotes",
    "description": "Full-screen sermon quote in a black box with a white frame, a name plate underneath and an optional round photo. *Asterisk* words use the highlight colour.",
    "color": "#b3221d",
    "hold": 0,
    "placement": {
      "x": 0,
      "y": 0,
      "scale": 1
    },
    "fields": [
      {
        "key": "quote",
        "label": "Quote (wrap words in *asterisks* to make them stand out; Enter = new line)",
        "type": "text",
        "default": "Your *tomorrow* is not cancelled. The God who started this good work will *finish what He began* in you.",
        "multiline": true
      },
      {
        "key": "ref",
        "label": "Scripture reference (optional)",
        "type": "text",
        "default": "(Phil. 1:6)"
      },
      {
        "key": "name",
        "label": "Speaker (name plate)",
        "type": "text",
        "default": "Pastor Firstname Lastname"
      },
      {
        "key": "photo",
        "label": "Speaker photo (optional)",
        "type": "image",
        "default": ""
      },
      {
        "key": "size",
        "label": "Text size",
        "type": "select",
        "default": "m",
        "options": [
          {
            "value": "s",
            "label": "Small"
          },
          {
            "value": "m",
            "label": "Medium"
          },
          {
            "value": "l",
            "label": "Large"
          },
          {
            "value": "xl",
            "label": "Extra large"
          }
        ]
      },
      {
        "key": "bg",
        "label": "Background colour",
        "type": "color",
        "default": "#b3221d"
      },
      {
        "key": "hl",
        "label": "Highlight colour (*words*)",
        "type": "color",
        "default": "#3ee0e6"
      }
    ],
    "animation": {
      "in": [
        [
          ".sq-box",
          "fade",
          0,
          {
            "d": 0.5
          }
        ],
        [
          ".sq-quote",
          "up",
          0.3,
          {
            "d": 0.7
          }
        ],
        [
          ".sq-plate",
          "up",
          0.5,
          {
            "d": 0.6
          }
        ],
        [
          ".sq-photo",
          "pop",
          0.6,
          {
            "d": 0.5
          }
        ]
      ]
    },
    "css": ".sq{position:relative;width:1920px;height:1080px;overflow:hidden;font-family:Montserrat,'Segoe UI',Arial,sans-serif}\n.sq .hl{color:var(--hl);font-weight:800}\n.sq .sq-ref{color:var(--hl);font-weight:800}\n.sq p{margin:0}\n.sq .pkg-img{display:block;width:100%;height:100%;object-fit:cover}\n\n.sq-c{background:var(--bg)}\n.sq-c::before{content:\"\";position:absolute;inset:0;background:radial-gradient(60% 70% at 85% 20%,rgba(255,255,255,.12),transparent 60%),repeating-linear-gradient(115deg,rgba(0,0,0,.08) 0 3px,transparent 3px 14px)}\n.sq-c .sq-box{position:absolute;left:240px;right:240px;top:110px;bottom:230px;background:rgba(10,10,12,.92);border:10px solid #f3f3f3;border-radius:60px;display:flex;flex-direction:column;justify-content:center;align-items:center;padding:60px 120px;box-shadow:0 30px 60px rgba(0,0,0,.4)}\n.sq-c .sq-quote{color:#fff;font:600 66px/1.32 Montserrat,Arial,sans-serif;text-align:center;text-wrap:balance}\n.sq-sz-s.sq-c .sq-quote{font-size:52px}.sq-sz-m.sq-c .sq-quote{font-size:60px}.sq-sz-xl.sq-c .sq-quote{font-size:78px}\n.sq-c .sq-ref{display:block;margin-top:18px}\n.sq-c .sq-plate{position:absolute;left:50%;bottom:120px;transform:translateX(-50%);background:#fff;color:var(--bg);font:800 44px 'Saira Semi Condensed',Montserrat,Arial,sans-serif;letter-spacing:.06em;text-transform:uppercase;padding:18px 54px;border-radius:6px;box-shadow:0 12px 30px rgba(0,0,0,.35);white-space:nowrap}\n.sq-c .sq-photo{position:absolute;right:120px;bottom:40px;width:290px;height:290px;border-radius:50%;border:10px solid #fff;overflow:hidden;background:var(--hl);box-shadow:0 14px 30px rgba(0,0,0,.4)}\n",
    "html": "<div class=\"sq sq-c sq-sz-{{size}} pkg-fullscreen\">\n  <div class=\"sq-box\"><p class=\"sq-quote\">{{quote|rich}}{{#ref}}<span class=\"sq-ref\">{{ref}}</span>{{/ref}}</p></div>\n  {{#name}}<div class=\"sq-plate\">{{name}}</div>{{/name}}\n  {{#photo}}<div class=\"sq-photo\">{{image:photo}}</div>{{/photo}}\n</div>"
  },
  {
    "format": "mce-graphic@1",
    "id": "sermon-split-portrait",
    "version": 1,
    "name": "Sermon Quote · Split Portrait",
    "category": "quotes",
    "description": "Full-screen sermon quote with a large photo on the left and bold type on the right. *Asterisk* words get a highlighted block in the highlight colour.",
    "color": "#14161b",
    "hold": 0,
    "placement": {
      "x": 0,
      "y": 0,
      "scale": 1
    },
    "fields": [
      {
        "key": "quote",
        "label": "Quote (wrap words in *asterisks* to make them stand out; Enter = new line)",
        "type": "text",
        "default": "Your *tomorrow* is not cancelled. The God who started this good work will *finish what He began* in you.",
        "multiline": true
      },
      {
        "key": "ref",
        "label": "Scripture reference (optional)",
        "type": "text",
        "default": "(Phil. 1:6)"
      },
      {
        "key": "name",
        "label": "Speaker",
        "type": "text",
        "default": "Pastor Firstname Lastname"
      },
      {
        "key": "title",
        "label": "Title / church (optional)",
        "type": "text",
        "default": "Lead Pastor, Your Church Name"
      },
      {
        "key": "series",
        "label": "Series label (optional)",
        "type": "text",
        "default": "Sunday Service · Week 3"
      },
      {
        "key": "photo",
        "label": "Speaker photo (optional)",
        "type": "image",
        "default": ""
      },
      {
        "key": "size",
        "label": "Text size",
        "type": "select",
        "default": "m",
        "options": [
          {
            "value": "s",
            "label": "Small"
          },
          {
            "value": "m",
            "label": "Medium"
          },
          {
            "value": "l",
            "label": "Large"
          },
          {
            "value": "xl",
            "label": "Extra large"
          }
        ]
      },
      {
        "key": "bg",
        "label": "Background colour",
        "type": "color",
        "default": "#14161b"
      },
      {
        "key": "hl",
        "label": "Highlight colour (*words*)",
        "type": "color",
        "default": "#ffcf3f"
      }
    ],
    "animation": {
      "in": [
        [
          ".sq-ph",
          "fade",
          0,
          {
            "d": 0.6
          }
        ],
        [
          ".sq-series",
          "up",
          0.2,
          {
            "d": 0.5
          }
        ],
        [
          ".sq-quote",
          "up",
          0.35,
          {
            "d": 0.7
          }
        ],
        [
          ".sq-name",
          "up",
          0.55,
          {
            "d": 0.6
          }
        ]
      ]
    },
    "css": ".sq{position:relative;width:1920px;height:1080px;overflow:hidden;font-family:Montserrat,'Segoe UI',Arial,sans-serif}\n.sq .hl{color:var(--hl);font-weight:800}\n.sq .sq-ref{color:var(--hl);font-weight:800}\n.sq p{margin:0}\n.sq .pkg-img{display:block;width:100%;height:100%;object-fit:cover}\n\n.sq-d{background:var(--bg);color:#fff}\n.sq-d .sq-ph{position:absolute;left:0;top:0;bottom:0;width:820px;background:#2a2d33}\n.sq-d .sq-ph .pkg-img{position:absolute;inset:0}\n.sq-d .sq-ph::after{content:\"\";position:absolute;inset:0;background:linear-gradient(90deg,transparent 45%,var(--bg) 100%)}\n.sq-d .sq-content{position:absolute;left:200px;right:200px;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center;gap:48px}\n.sq-d.has-photo .sq-content{left:820px;right:140px}\n.sq-d .sq-series{display:flex;align-items:center;gap:18px;font:700 30px Montserrat,Arial,sans-serif;letter-spacing:.2em;text-transform:uppercase;color:var(--hl)}\n.sq-d .sq-series::before{content:\"\";width:70px;height:6px;background:var(--hl)}\n.sq-d .sq-quote{font:700 84px/1.3 'Saira Semi Condensed',Montserrat,Arial,sans-serif;text-wrap:balance}\n.sq-sz-s.sq-d .sq-quote{font-size:64px}.sq-sz-m.sq-d .sq-quote{font-size:76px}.sq-sz-xl.sq-d .sq-quote{font-size:100px}\n.sq-d .sq-quote .hl{color:var(--bg);background:var(--hl);padding:0 .14em;box-decoration-break:clone;-webkit-box-decoration-break:clone;font-weight:700}\n.sq-d .sq-ref{display:block;font:700 40px Montserrat,Arial,sans-serif;color:var(--hl);margin-top:26px}\n.sq-d .sq-name{font:800 50px Montserrat,Arial,sans-serif}\n.sq-d .sq-name small{display:block;font:500 34px Montserrat,Arial,sans-serif;color:rgba(255,255,255,.7);margin-top:8px}\n",
    "html": "<div class=\"sq sq-d sq-sz-{{size}} pkg-fullscreen {{#photo}}has-photo{{/photo}}\">\n  {{#photo}}<div class=\"sq-ph\">{{image:photo}}</div>{{/photo}}\n  <div class=\"sq-content\">\n    {{#series}}<div class=\"sq-series\">{{series}}</div>{{/series}}\n    <p class=\"sq-quote\">{{quote|rich}}{{#ref}}<span class=\"sq-ref\">{{ref}}</span>{{/ref}}</p>\n    {{#name}}<div class=\"sq-name\">{{name}}{{#title}}<small>{{title}}</small>{{/title}}</div>{{/name}}\n  </div>\n</div>"
  },
  {
    "format": "mce-graphic@1",
    "id": "speaker-bar-strip",
    "version": 1,
    "name": "Speaker · Bar and Strip",
    "category": "speaker",
    "description": "Name on a solid bar with the title on a white strip below it. The bar wipes in from the left, the strip follows and each line slides into place",
    "color": "#0f6e8c",
    "hold": 5,
    "placement": {
      "x": 110,
      "y": 90,
      "scale": 1
    },
    "fields": [
      {
        "key": "name",
        "label": "Name",
        "type": "text",
        "default": "Your Name"
      },
      {
        "key": "title",
        "label": "Title",
        "type": "text",
        "default": "Your Title"
      },
      {
        "key": "plate",
        "label": "Bar colour",
        "type": "color",
        "default": "#0f6e8c",
        "shades": true
      },
      {
        "key": "plate2",
        "label": "Second bar colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "t",
        "label": "Name colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "t2",
        "label": "Title colour",
        "type": "color",
        "default": "#0b2230"
      }
    ],
    "animation": {
      "in": [
        [
          ".s1-name",
          "wipeL",
          0,
          {
            "d": 0.6
          }
        ],
        [
          ".s1-name span",
          "left",
          0.25,
          {
            "d": 0.5
          }
        ],
        [
          ".s1-title",
          "wipeL",
          0.35,
          {
            "d": 0.55
          }
        ],
        [
          ".s1-title span",
          "left",
          0.55,
          {
            "d": 0.45
          }
        ]
      ]
    },
    "css": ".s1{display:inline-flex;flex-direction:column;align-items:flex-start}\n.s1-name{background:var(--plate);padding:16px 36px 18px;overflow:hidden}\n.s1-name span{display:block;font:800 58px/1 Montserrat,\"MCE Archivo\",Arial,sans-serif;color:var(--t);white-space:nowrap}\n.s1-title{background:var(--plate2);padding:11px 36px 12px;overflow:hidden}\n.s1-title span{display:block;font:700 32px/1 Montserrat,\"MCE Archivo\",Arial,sans-serif;color:var(--t2);white-space:nowrap}",
    "html": "<div class=\"s1\">\n  <div class=\"s1-name\"><span>{{name}}</span></div>\n  {{#title}}<div class=\"s1-title\"><span>{{title}}</span></div>{{/title}}\n</div>"
  },
  {
    "format": "mce-graphic@1",
    "id": "speaker-offset-strip",
    "version": 1,
    "name": "Speaker · Offset Strip",
    "category": "speaker",
    "description": "Name bar with the title strip set off to the right underneath, like a step. The bar wipes in, then the strip wipes the other way",
    "color": "#0f6e8c",
    "hold": 5,
    "placement": {
      "x": 110,
      "y": 90,
      "scale": 1
    },
    "fields": [
      {
        "key": "name",
        "label": "Name",
        "type": "text",
        "default": "Your Name"
      },
      {
        "key": "title",
        "label": "Title",
        "type": "text",
        "default": "Your Title"
      },
      {
        "key": "plate",
        "label": "Bar colour",
        "type": "color",
        "default": "#0f6e8c",
        "shades": true
      },
      {
        "key": "plate2",
        "label": "Second bar colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "t",
        "label": "Name colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "t2",
        "label": "Title colour",
        "type": "color",
        "default": "#0b2230"
      }
    ],
    "animation": {
      "in": [
        [
          ".s2-name",
          "wipeL",
          0,
          {
            "d": 0.6
          }
        ],
        [
          ".s2-name span",
          "maskUp",
          0.3
        ],
        [
          ".s2-title",
          "wipeR",
          0.4,
          {
            "d": 0.55
          }
        ],
        [
          ".s2-title span",
          "right",
          0.6,
          {
            "d": 0.45
          }
        ]
      ]
    },
    "css": ".s2{display:inline-flex;flex-direction:column;align-items:flex-end}\n.s2-name{background:var(--plate);padding:14px 40px 16px;margin-right:64px;overflow:hidden}\n.s2-name span{display:block;font:800 56px/1 Montserrat,\"MCE Archivo\",Arial,sans-serif;color:var(--t);white-space:nowrap}\n.s2-title{background:var(--plate2);padding:9px 30px 10px;overflow:hidden;min-width:60%}\n.s2-title span{display:block;font:700 30px/1 Montserrat,\"MCE Archivo\",Arial,sans-serif;color:var(--t2);white-space:nowrap;text-align:right}",
    "html": "<div class=\"s2\">\n  <div class=\"s2-name\"><span>{{name}}</span></div>\n  {{#title}}<div class=\"s2-title\"><span>{{title}}</span></div>{{/title}}\n</div>"
  },
  {
    "format": "mce-graphic@1",
    "id": "speaker-underline-duo",
    "version": 1,
    "name": "Speaker · Underlines",
    "category": "speaker",
    "description": "First and last name in capitals over thin rules, the last name larger and stepped to the right. No box, just lines that draw across and letters that rise",
    "color": "#0f6e8c",
    "hold": 5,
    "placement": {
      "x": 110,
      "y": 90,
      "scale": 1
    },
    "fields": [
      {
        "key": "firstName",
        "label": "First name",
        "type": "text",
        "default": "Your"
      },
      {
        "key": "lastName",
        "label": "Last name",
        "type": "text",
        "default": "Name"
      },
      {
        "key": "title",
        "label": "Title",
        "type": "text",
        "default": "Your Title"
      },
      {
        "key": "t",
        "label": "Name colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "line",
        "label": "Line colour",
        "type": "color",
        "default": "#ffffff"
      }
    ],
    "animation": {
      "in": [
        [
          ".s3-r1 .s3-rule",
          "growX",
          0,
          {
            "d": 0.6
          }
        ],
        [
          ".s3-r2 .s3-rule",
          "growX",
          0.15,
          {
            "d": 0.6
          }
        ],
        [
          ".s3-r1 .s3-tx span",
          "maskUp",
          0.3
        ],
        [
          ".s3-r2 .s3-tx span",
          "maskUp",
          0.42
        ],
        [
          ".s3-title",
          "fade",
          0.7
        ]
      ]
    },
    "css": ".s3{display:inline-flex;flex-direction:column;align-items:flex-start}\n.s3-row{position:relative;display:inline-block;padding:0 26px 10px 4px}\n.s3-r2{margin-left:90px;margin-top:6px}\n.s3-tx{overflow:hidden}\n.s3-r1 .s3-tx span{display:block;font:700 46px/1 Montserrat,\"MCE Archivo\",Arial,sans-serif;color:var(--t);text-transform:uppercase;letter-spacing:.02em;white-space:nowrap}\n.s3-r2 .s3-tx span{display:block;font:800 74px/1 Montserrat,\"MCE Archivo\",Arial,sans-serif;color:var(--t);text-transform:uppercase;letter-spacing:.01em;white-space:nowrap}\n.s3-rule{position:absolute;left:0;right:0;bottom:0;height:4px;background:var(--line)}\n.s3-title{margin:14px 0 0 94px;font:600 28px/1 Montserrat,\"MCE Archivo\",Arial,sans-serif;color:var(--t);white-space:nowrap;text-shadow:0 2px 6px rgba(0,0,0,.45)}\n.s3-tx span{text-shadow:0 2px 8px rgba(0,0,0,.4)}",
    "html": "<div class=\"s3\">\n  <div class=\"s3-row s3-r1\"><div class=\"s3-tx\"><span>{{firstName}}</span></div><i class=\"s3-rule\"></i></div>\n  <div class=\"s3-row s3-r2\"><div class=\"s3-tx\"><span>{{lastName}}</span></div><i class=\"s3-rule\"></i></div>\n  {{#title}}<div class=\"s3-title\">{{title}}</div>{{/title}}\n</div>"
  },
  {
    "format": "mce-graphic@1",
    "id": "speaker-solid-box",
    "version": 1,
    "name": "Speaker · Solid Box",
    "category": "speaker",
    "description": "Name in bold capitals with the title underneath, together in one solid box. The box wipes up and the words rise inside it",
    "color": "#0f6e8c",
    "hold": 5,
    "placement": {
      "x": 110,
      "y": 90,
      "scale": 1
    },
    "fields": [
      {
        "key": "name",
        "label": "Name",
        "type": "text",
        "default": "Your Name"
      },
      {
        "key": "title",
        "label": "Title",
        "type": "text",
        "default": "Your Title"
      },
      {
        "key": "plate",
        "label": "Bar colour",
        "type": "color",
        "default": "#0f6e8c",
        "shades": true
      },
      {
        "key": "t",
        "label": "Name colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "t2",
        "label": "Title colour",
        "type": "color",
        "default": "#ffffff"
      }
    ],
    "animation": {
      "in": [
        [
          ".s4",
          "wipeU",
          0,
          {
            "d": 0.55
          }
        ],
        [
          ".s4-name span",
          "maskUp",
          0.25
        ],
        [
          ".s4-title span",
          "maskUp",
          0.4
        ]
      ]
    },
    "css": ".s4{display:inline-block;background:var(--plate);padding:18px 38px 20px;overflow:hidden;box-shadow:0 12px 30px rgba(0,0,0,.28)}\n.s4-name,.s4-title{overflow:hidden}\n.s4-name span{display:block;font:800 54px/1 Montserrat,\"MCE Archivo\",Arial,sans-serif;color:var(--t);text-transform:uppercase;white-space:nowrap}\n.s4-title span{display:block;margin-top:8px;font:600 30px/1 Montserrat,\"MCE Archivo\",Arial,sans-serif;color:var(--t2);white-space:nowrap}",
    "html": "<div class=\"s4\"><div class=\"s4-name\"><span>{{name}}</span></div>{{#title}}<div class=\"s4-title\"><span>{{title}}</span></div>{{/title}}</div>"
  },
  {
    "format": "mce-graphic@1",
    "id": "speaker-bold-outline",
    "version": 1,
    "name": "Speaker · Bold Outline",
    "category": "speaker",
    "description": "A big name in capitals inside a white outline, the title tucked in at the bottom right. The frame opens from the middle and the name sweeps in",
    "color": "#0f6e8c",
    "hold": 5,
    "placement": {
      "x": 110,
      "y": 90,
      "scale": 1
    },
    "fields": [
      {
        "key": "name",
        "label": "Name",
        "type": "text",
        "default": "Your Name"
      },
      {
        "key": "title",
        "label": "Title",
        "type": "text",
        "default": "Your Title"
      },
      {
        "key": "t",
        "label": "Name colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "line",
        "label": "Line colour",
        "type": "color",
        "default": "#ffffff"
      }
    ],
    "animation": {
      "in": [
        [
          ".s5-frame",
          "wipeC",
          0,
          {
            "d": 0.6
          }
        ],
        [
          ".s5-name",
          "blurL",
          0.3
        ],
        [
          ".s5-title",
          "fade",
          0.55
        ]
      ]
    },
    "css": ".s5{position:relative;display:inline-flex;flex-direction:column;align-items:flex-start;padding:14px 30px 14px 24px}\n.s5-frame{position:absolute;inset:0;border:4px solid var(--line)}\n.s5-name{font:900 84px/0.95 Montserrat,\"MCE Archivo\",Arial,sans-serif;color:var(--t);text-transform:uppercase;white-space:nowrap;text-shadow:0 2px 10px rgba(0,0,0,.35)}\n.s5-title{align-self:flex-end;margin-top:4px;font:600 28px/1 Montserrat,\"MCE Archivo\",Arial,sans-serif;color:var(--t);white-space:nowrap}",
    "html": "<div class=\"s5\"><i class=\"s5-frame\"></i><div class=\"s5-name\">{{name}}</div>{{#title}}<div class=\"s5-title\">{{title}}</div>{{/title}}</div>"
  },
  {
    "format": "mce-graphic@1",
    "id": "speaker-wide-box",
    "version": 1,
    "name": "Speaker · Wide Box",
    "category": "speaker",
    "description": "Name and title on one wide coloured box with generous room. The box stretches out from the left and both lines rise in",
    "color": "#0f6e8c",
    "hold": 5,
    "placement": {
      "x": 110,
      "y": 90,
      "scale": 1
    },
    "fields": [
      {
        "key": "name",
        "label": "Name",
        "type": "text",
        "default": "Your Name"
      },
      {
        "key": "title",
        "label": "Title",
        "type": "text",
        "default": "Your Title"
      },
      {
        "key": "plate",
        "label": "Bar colour",
        "type": "color",
        "default": "#0f6e8c",
        "shades": true
      },
      {
        "key": "t",
        "label": "Name colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "t2",
        "label": "Title colour",
        "type": "color",
        "default": "#ffffff"
      }
    ],
    "animation": {
      "in": [
        [
          ".s6",
          "growX",
          0,
          {
            "d": 0.65
          }
        ],
        [
          ".s6-name span",
          "maskUp",
          0.3
        ],
        [
          ".s6-title span",
          "maskUp",
          0.45
        ]
      ]
    },
    "css": ".s6{display:inline-block;min-width:560px;background:var(--plate);padding:20px 70px 22px 40px;overflow:hidden}\n.s6-name,.s6-title{overflow:hidden}\n.s6-name span{display:block;font:800 56px/1 Montserrat,\"MCE Archivo\",Arial,sans-serif;color:var(--t);white-space:nowrap}\n.s6-title span{display:block;margin-top:6px;font:600 32px/1 Montserrat,\"MCE Archivo\",Arial,sans-serif;color:var(--t2);white-space:nowrap}",
    "html": "<div class=\"s6\"><div class=\"s6-name\"><span>{{name}}</span></div>{{#title}}<div class=\"s6-title\"><span>{{title}}</span></div>{{/title}}</div>"
  },
  {
    "format": "mce-graphic@1",
    "id": "speaker-stacked-pair",
    "version": 1,
    "name": "Speaker · Stacked Pair",
    "category": "speaker",
    "description": "Name on a coloured bar stacked on a white title bar of the same width. The bars wipe in one after the other and the text rises",
    "color": "#0f6e8c",
    "hold": 5,
    "placement": {
      "x": 110,
      "y": 90,
      "scale": 1
    },
    "fields": [
      {
        "key": "name",
        "label": "Name",
        "type": "text",
        "default": "Your Name"
      },
      {
        "key": "title",
        "label": "Title",
        "type": "text",
        "default": "Your Title"
      },
      {
        "key": "plate",
        "label": "Bar colour",
        "type": "color",
        "default": "#0f6e8c",
        "shades": true
      },
      {
        "key": "plate2",
        "label": "Second bar colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "t",
        "label": "Name colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "t2",
        "label": "Title colour",
        "type": "color",
        "default": "#0b2230"
      }
    ],
    "animation": {
      "in": [
        [
          ".s7-name",
          "wipeL",
          0,
          {
            "d": 0.55
          }
        ],
        [
          ".s7-title",
          "wipeL",
          0.18,
          {
            "d": 0.55
          }
        ],
        [
          ".s7-name span",
          "maskUp",
          0.35
        ],
        [
          ".s7-title span",
          "fade",
          0.55
        ]
      ]
    },
    "css": ".s7{display:inline-grid}\n.s7-name{background:var(--plate);padding:12px 30px 12px;overflow:hidden}\n.s7-name span{display:block;font:800 52px/1 Montserrat,\"MCE Archivo\",Arial,sans-serif;color:var(--t);white-space:nowrap}\n.s7-title{background:var(--plate2);padding:8px 30px 9px;overflow:hidden}\n.s7-title span{display:block;font:700 28px/1 Montserrat,\"MCE Archivo\",Arial,sans-serif;color:var(--t2);white-space:nowrap}",
    "html": "<div class=\"s7\"><div class=\"s7-name\"><span>{{name}}</span></div>{{#title}}<div class=\"s7-title\"><span>{{title}}</span></div>{{/title}}</div>"
  },
  {
    "format": "mce-graphic@1",
    "id": "speaker-split-name",
    "version": 1,
    "name": "Speaker · Split Name",
    "category": "speaker",
    "description": "First name on a coloured block, last name on a white block beside it, both in heavy capitals. The blocks wipe towards each other",
    "color": "#0f6e8c",
    "hold": 5,
    "placement": {
      "x": 110,
      "y": 90,
      "scale": 1
    },
    "fields": [
      {
        "key": "firstName",
        "label": "First name",
        "type": "text",
        "default": "Your"
      },
      {
        "key": "lastName",
        "label": "Last name",
        "type": "text",
        "default": "Name"
      },
      {
        "key": "title",
        "label": "Title",
        "type": "text",
        "default": "Your Title"
      },
      {
        "key": "plate",
        "label": "Bar colour",
        "type": "color",
        "default": "#0f6e8c",
        "shades": true
      },
      {
        "key": "plate2",
        "label": "Second bar colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "t",
        "label": "Name colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "t2",
        "label": "Last name colour",
        "type": "color",
        "default": "#0b2230"
      }
    ],
    "animation": {
      "in": [
        [
          ".s8-first",
          "wipeR",
          0,
          {
            "d": 0.55
          }
        ],
        [
          ".s8-last",
          "wipeL",
          0.15,
          {
            "d": 0.55
          }
        ],
        [
          ".s8-first span",
          "maskUp",
          0.35
        ],
        [
          ".s8-last span",
          "maskUp",
          0.45
        ],
        [
          ".s8-title",
          "up",
          0.65,
          {
            "d": 0.45
          }
        ]
      ]
    },
    "css": ".s8{display:inline-flex;align-items:stretch}\n.s8-first{background:var(--plate);padding:12px 22px 10px 28px;overflow:hidden}\n.s8-last{background:var(--plate2);padding:12px 28px 10px 22px;overflow:hidden}\n.s8-first span{display:block;font:900 66px/1 Montserrat,\"MCE Archivo\",Arial,sans-serif;color:var(--t);text-transform:uppercase;white-space:nowrap}\n.s8-last span{display:block;font:900 66px/1 Montserrat,\"MCE Archivo\",Arial,sans-serif;color:var(--t2);text-transform:uppercase;white-space:nowrap}\n.s8-title{margin-top:10px;font:600 28px/1 Montserrat,\"MCE Archivo\",Arial,sans-serif;color:#fff;white-space:nowrap;text-shadow:0 2px 6px rgba(0,0,0,.45)}",
    "html": "<div class=\"s8\"><div class=\"s8-first\"><span>{{firstName}}</span></div><div class=\"s8-last\"><span>{{lastName}}</span></div></div>{{#title}}<div class=\"s8-title\">{{title}}</div>{{/title}}"
  },
  {
    "format": "mce-graphic@1",
    "id": "speaker-thin-frame",
    "version": 1,
    "name": "Speaker · Thin Frame",
    "category": "speaker",
    "description": "Name and title inside a thin white frame. A light, open look that suits busy pictures. The frame opens from the middle and the words slide in",
    "color": "#0f6e8c",
    "hold": 5,
    "placement": {
      "x": 110,
      "y": 90,
      "scale": 1
    },
    "fields": [
      {
        "key": "name",
        "label": "Name",
        "type": "text",
        "default": "Your Name"
      },
      {
        "key": "title",
        "label": "Title",
        "type": "text",
        "default": "Your Title"
      },
      {
        "key": "t",
        "label": "Name colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "line",
        "label": "Line colour",
        "type": "color",
        "default": "#ffffff"
      }
    ],
    "animation": {
      "in": [
        [
          ".s9-frame",
          "wipeC",
          0,
          {
            "d": 0.6
          }
        ],
        [
          ".s9-name",
          "left",
          0.3,
          {
            "d": 0.5
          }
        ],
        [
          ".s9-title",
          "left",
          0.45,
          {
            "d": 0.5
          }
        ]
      ]
    },
    "css": ".s9{position:relative;display:inline-block;min-width:440px;padding:16px 60px 18px 24px}\n.s9-frame{position:absolute;inset:0;border:3px solid var(--line)}\n.s9-name{font:700 44px/1 Montserrat,\"MCE Archivo\",Arial,sans-serif;color:var(--t);white-space:nowrap;text-shadow:0 2px 8px rgba(0,0,0,.4)}\n.s9-title{margin-top:6px;font:600 26px/1 Montserrat,\"MCE Archivo\",Arial,sans-serif;color:var(--t);white-space:nowrap;text-shadow:0 2px 6px rgba(0,0,0,.4)}",
    "html": "<div class=\"s9\"><i class=\"s9-frame\"></i><div class=\"s9-name\">{{name}}</div>{{#title}}<div class=\"s9-title\">{{title}}</div>{{/title}}</div>"
  },
  {
    "format": "mce-graphic@1",
    "id": "speaker-clean-text",
    "version": 1,
    "name": "Speaker · Clean Text",
    "category": "speaker",
    "description": "Just the name and title, no box. Bold white type with a soft shadow so it reads over any picture. Each line rises out of a mask",
    "color": "#0f6e8c",
    "hold": 5,
    "placement": {
      "x": 110,
      "y": 90,
      "scale": 1
    },
    "fields": [
      {
        "key": "name",
        "label": "Name",
        "type": "text",
        "default": "Your Name"
      },
      {
        "key": "title",
        "label": "Title",
        "type": "text",
        "default": "Your Title"
      },
      {
        "key": "t",
        "label": "Name colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "t2",
        "label": "Title colour",
        "type": "color",
        "default": "#ffffff"
      }
    ],
    "animation": {
      "in": [
        [
          ".s10-name",
          "maskUp",
          0,
          {
            "d": 0.55
          }
        ],
        [
          ".s10-title",
          "maskUp",
          0.22,
          {
            "d": 0.55
          }
        ]
      ]
    },
    "css": ".s10{display:inline-block}\n.s10-l{overflow:hidden;padding:0 8px 4px 0}\n.s10-name{display:block;font:800 60px/1 Montserrat,\"MCE Archivo\",Arial,sans-serif;color:var(--t);white-space:nowrap;text-shadow:0 3px 12px rgba(0,0,0,.55)}\n.s10-title{display:block;margin-top:2px;font:700 32px/1 Montserrat,\"MCE Archivo\",Arial,sans-serif;color:var(--t2);white-space:nowrap;text-shadow:0 2px 8px rgba(0,0,0,.55)}",
    "html": "<div class=\"s10\"><div class=\"s10-l\"><span class=\"s10-name\">{{name}}</span></div>{{#title}}<div class=\"s10-l\"><span class=\"s10-title\">{{title}}</span></div>{{/title}}</div>"
  },
  {
    "format": "mce-graphic@1",
    "id": "speaker-spaced-caps",
    "version": 1,
    "name": "Speaker · Spaced Capitals",
    "category": "speaker",
    "description": "Name in widely spaced capitals on a coloured bar with the title centred on a small white strip below. The letters settle into place as the bar opens from the middle",
    "color": "#0f6e8c",
    "hold": 5,
    "placement": {
      "x": 110,
      "y": 90,
      "scale": 1
    },
    "fields": [
      {
        "key": "name",
        "label": "Name",
        "type": "text",
        "default": "Your Name"
      },
      {
        "key": "title",
        "label": "Title",
        "type": "text",
        "default": "Your Title"
      },
      {
        "key": "plate",
        "label": "Bar colour",
        "type": "color",
        "default": "#0f6e8c",
        "shades": true
      },
      {
        "key": "plate2",
        "label": "Second bar colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "t",
        "label": "Name colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "t2",
        "label": "Title colour",
        "type": "color",
        "default": "#0b2230"
      }
    ],
    "animation": {
      "in": [
        [
          ".s11-name",
          "wipeC",
          0,
          {
            "d": 0.6
          }
        ],
        {
          "sel": ".s11-name span",
          "from": {
            "letterSpacing": "0.5em",
            "opacity": 0
          },
          "to": {
            "letterSpacing": "0.12em",
            "opacity": 1
          },
          "at": 0.2,
          "d": 0.8,
          "e": "expo.out"
        },
        [
          ".s11-title",
          "wipeC",
          0.45,
          {
            "d": 0.5
          }
        ],
        [
          ".s11-title span",
          "fade",
          0.6
        ]
      ]
    },
    "css": ".s11{display:inline-flex;flex-direction:column;align-items:center}\n.s11-name{background:var(--plate);padding:12px 34px 13px;overflow:hidden}\n.s11-name span{display:block;font:800 48px/1 Montserrat,\"MCE Archivo\",Arial,sans-serif;color:var(--t);text-transform:uppercase;letter-spacing:.12em;white-space:nowrap}\n.s11-title{background:var(--plate2);padding:7px 26px 8px;margin-top:6px;overflow:hidden}\n.s11-title span{display:block;font:700 24px/1 Montserrat,\"MCE Archivo\",Arial,sans-serif;color:var(--t2);letter-spacing:.14em;white-space:nowrap}",
    "html": "<div class=\"s11\"><div class=\"s11-name\"><span>{{name}}</span></div>{{#title}}<div class=\"s11-title\"><span>{{title}}</span></div>{{/title}}</div>"
  },
  {
    "format": "mce-graphic@1",
    "id": "speaker-two-tone-tag",
    "version": 1,
    "name": "Speaker · Two-Tone and Tag",
    "category": "speaker",
    "description": "A large first name on a coloured block, the last name on a white block beside it and the title on a small coloured tag underneath. Each piece wipes in in turn",
    "color": "#0f6e8c",
    "hold": 5,
    "placement": {
      "x": 110,
      "y": 90,
      "scale": 1
    },
    "fields": [
      {
        "key": "firstName",
        "label": "First name",
        "type": "text",
        "default": "Your"
      },
      {
        "key": "lastName",
        "label": "Last name",
        "type": "text",
        "default": "Name"
      },
      {
        "key": "title",
        "label": "Title",
        "type": "text",
        "default": "Your Title"
      },
      {
        "key": "plate",
        "label": "Bar colour",
        "type": "color",
        "default": "#0f6e8c",
        "shades": true
      },
      {
        "key": "plate2",
        "label": "Second bar colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "t",
        "label": "Name colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "t2",
        "label": "Title colour",
        "type": "color",
        "default": "#0b2230"
      }
    ],
    "animation": {
      "in": [
        [
          ".s12-first",
          "wipeL",
          0,
          {
            "d": 0.55
          }
        ],
        [
          ".s12-last",
          "wipeL",
          0.2,
          {
            "d": 0.5
          }
        ],
        [
          ".s12-tag",
          "wipeL",
          0.38,
          {
            "d": 0.45
          }
        ],
        [
          ".s12-first span",
          "maskUp",
          0.3
        ],
        [
          ".s12-last span",
          "maskUp",
          0.42
        ],
        [
          ".s12-tag span",
          "fade",
          0.6
        ]
      ]
    },
    "css": ".s12{display:inline-flex;flex-direction:column;align-items:flex-start}\n.s12-row{display:inline-flex;align-items:flex-end}\n.s12-first{background:var(--plate);padding:8px 22px 8px 26px;overflow:hidden}\n.s12-first span{display:block;font:800 72px/1 Montserrat,\"MCE Archivo\",Arial,sans-serif;color:var(--t);white-space:nowrap}\n.s12-last{background:var(--plate2);padding:6px 20px 6px 18px;overflow:hidden;margin-bottom:6px}\n.s12-last span{display:block;font:700 42px/1 Montserrat,\"MCE Archivo\",Arial,sans-serif;color:var(--t2);white-space:nowrap}\n.s12-tag{background:var(--plate);padding:6px 24px 7px;margin-left:56px;overflow:hidden}\n.s12-tag span{display:block;font:600 26px/1 Montserrat,\"MCE Archivo\",Arial,sans-serif;color:var(--t);white-space:nowrap}",
    "html": "<div class=\"s12\"><div class=\"s12-row\"><div class=\"s12-first\"><span>{{firstName}}</span></div><div class=\"s12-last\"><span>{{lastName}}</span></div></div>{{#title}}<div class=\"s12-tag\"><span>{{title}}</span></div>{{/title}}</div>"
  },
  {
    "format": "mce-graphic@1",
    "id": "subscribe-click",
    "version": 1,
    "name": "Subscribe · Click Reminder",
    "category": "subscribe",
    "tags": [
      "Subscribe",
      "YouTube",
      "Channel",
      "Click"
    ],
    "addedAt": "2026-11-05",
    "description": "A channel card rises in, a pointer clicks Subscribe and the button turns into Subscribed with a ringing bell, then the card drops away",
    "color": "#0f0f0f",
    "hold": 5,
    "placement": {
      "x": 120,
      "y": 100,
      "scale": 1
    },
    "fields": [
      {
        "key": "channel",
        "label": "Channel name",
        "type": "text",
        "default": "Your Church Name"
      },
      {
        "key": "subscribe",
        "label": "Button text",
        "type": "text",
        "default": "Subscribe"
      },
      {
        "key": "subscribed",
        "label": "Button text after the click",
        "type": "text",
        "default": "Subscribed"
      },
      {
        "key": "avatar",
        "label": "Channel picture",
        "type": "image",
        "default": ""
      },
      {
        "key": "card",
        "label": "Card colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "ink",
        "label": "Text colour",
        "type": "color",
        "default": "#0f0f0f"
      },
      {
        "key": "btn",
        "label": "Button colour",
        "type": "color",
        "default": "#0f0f0f"
      },
      {
        "key": "btnText",
        "label": "Button text colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "done",
        "label": "Subscribed button colour",
        "type": "color",
        "default": "#ececec"
      }
    ],
    "html": "<div class=\"ys\"><div class=\"ys-card\"><div class=\"ys-av\"><svg class=\"ys-person\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"9\" r=\"4.2\"/><path d=\"M3.5 22c.6-4.6 4.1-7.4 8.5-7.4s7.9 2.8 8.5 7.4z\"/></svg>{{image:avatar}}</div><div class=\"ys-txt\"><div class=\"ys-name\"><span>{{channel}}</span><svg class=\"ys-ok\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"12\" r=\"10\" fill=\"currentColor\"/><path d=\"m7.5 12.3 3 3 6-6.2\" fill=\"none\" stroke=\"var(--card)\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/></svg></div><div class=\"ys-btn\"><span class=\"ys-sub\">{{subscribe}}</span><span class=\"ys-done\">{{icon=bell}}<span>{{subscribed}}</span><svg class=\"ys-chev\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"m6 9 6 6 6-6\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/></svg></span><div class=\"ys-hand\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path fill=\"#ffffff\" stroke=\"#111111\" stroke-width=\"1.2\" stroke-linejoin=\"round\" d=\"M9 3.6a1.5 1.5 0 0 1 3 0V11h.4V9.6a1.5 1.5 0 0 1 3 0V11h.4v-.4a1.5 1.5 0 0 1 3 0V12h.2a1.4 1.4 0 0 1 2.8 0v4.4c0 3.6-2.9 6.5-6.5 6.5h-1.7a6 6 0 0 1-4.6-2.2l-4.4-5.4a1.5 1.5 0 0 1 2.2-2L9 15z\"/></svg></div></div></div></div></div>",
    "css": ".ys{display:inline-block;padding:20px 30px 40px}\n.ys-card{position:relative;display:flex;align-items:center;gap:24px;background:var(--card);border-radius:70px;padding:18px 52px 18px 18px;box-shadow:0 12px 34px rgba(0,0,0,.28)}\n.ys-av{position:relative;flex:none;width:100px;height:100px;border-radius:50%;overflow:hidden;background:#d6d6d6}\n.ys-person{position:absolute;left:12%;top:12%;width:76%;height:76%;fill:#f4f4f4}\n.ys-av .pkg-img{position:absolute;inset:0;width:100%;height:100%;max-width:none;max-height:none;object-fit:cover}\n.ys-txt{display:flex;flex-direction:column;align-items:flex-start}\n.ys-name{display:flex;align-items:center;gap:9px;font:700 32px/1.1 Roboto,Arial,sans-serif;color:var(--ink);white-space:nowrap}\n.ys-ok{width:22px;height:22px;flex:none;color:var(--ink);opacity:.55}\n.ys-btn{position:relative;display:grid;margin-top:12px}\n.ys-btn>span{grid-area:1/1;display:inline-flex;align-items:center;justify-content:center;gap:10px;height:52px;padding:0 32px;border-radius:26px;font:500 24px/1 Roboto,Arial,sans-serif;white-space:nowrap}\n.ys-sub{background:var(--btn);color:var(--btnText)}\n.ys-done{background:var(--done);color:var(--ink);opacity:0}\n.ys-done .ic{width:26px;height:26px}\n.ys-chev{width:22px;height:22px}\n.ys-hand{position:absolute;left:52%;top:38%;width:58px;height:58px;opacity:0;filter:drop-shadow(0 3px 4px rgba(0,0,0,.35));z-index:2}\n.ys-hand svg{display:block;width:100%;height:100%}",
    "animation": {
      "in": [
        {
          "sel": ".ys-card",
          "from": {
            "y": 280,
            "opacity": 0
          },
          "to": {
            "y": 0,
            "opacity": 1
          },
          "d": 0.75,
          "e": "back.out(1.3)",
          "at": 0
        },
        {
          "sel": ".ys-hand",
          "from": {
            "x": 200,
            "y": 170,
            "opacity": 0
          },
          "to": {
            "x": 0,
            "y": 0,
            "opacity": 1
          },
          "d": 0.8,
          "e": "power2.inOut",
          "at": 0.9
        },
        {
          "sel": ".ys-hand",
          "to": {
            "scale": 0.8
          },
          "d": 0.12,
          "e": "power1.in",
          "at": 1.75
        },
        {
          "sel": ".ys-hand",
          "to": {
            "scale": 1
          },
          "d": 0.2,
          "e": "power1.out",
          "at": 1.88
        },
        {
          "sel": ".ys-sub",
          "to": {
            "opacity": 0
          },
          "d": 0.15,
          "at": 1.86
        },
        {
          "sel": ".ys-done",
          "from": {
            "opacity": 0,
            "scale": 0.85
          },
          "to": {
            "opacity": 1,
            "scale": 1
          },
          "d": 0.35,
          "e": "back.out(2)",
          "at": 1.86
        },
        {
          "sel": ".ys-done .ic",
          "from": {
            "rotation": -28,
            "transformOrigin": "50% 15%"
          },
          "to": {
            "rotation": 0
          },
          "d": 0.9,
          "e": "elastic.out(1,0.3)",
          "at": 2
        },
        {
          "sel": ".ys-hand",
          "to": {
            "x": 110,
            "y": 130,
            "opacity": 0
          },
          "d": 0.6,
          "e": "power2.in",
          "at": 2.45
        }
      ],
      "out": [
        {
          "sel": ".ys-card",
          "to": {
            "y": 280,
            "opacity": 0
          },
          "d": 0.5,
          "e": "power3.in",
          "at": 0
        }
      ]
    }
  },
  {
    "format": "mce-graphic@1",
    "id": "logo-block-intro",
    "version": 1,
    "name": "Logo Intro · Block Wipe",
    "category": "branding",
    "tags": [
      "Logo",
      "Intro",
      "Full screen"
    ],
    "addedAt": "2026-11-05",
    "description": "Full-screen logo sting: a colour panel wipes in with a stepped edge, the logo pops up with four light rays, then it all wipes away",
    "color": "#4a5578",
    "hold": 3,
    "placement": {
      "x": 0,
      "y": 0,
      "scale": 1
    },
    "fields": [
      {
        "key": "logo",
        "label": "Logo",
        "type": "image",
        "default": ""
      },
      {
        "key": "text",
        "label": "Logo text (shown when no logo is picked; type | for a new line)",
        "type": "text",
        "default": "YOUR|LOGO|HERE"
      },
      {
        "key": "panel",
        "label": "Panel colour",
        "type": "color",
        "default": "#4a5578",
        "shades": true
      },
      {
        "key": "ink",
        "label": "Text and ray colour",
        "type": "color",
        "default": "#ffffff"
      }
    ],
    "html": "<div class=\"li pkg-fullscreen\"><div class=\"li-strips\"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div><div class=\"li-mid\"><div class=\"li-rays\"><span class=\"li-ray li-r1\"><i></i></span><span class=\"li-ray li-r2\"><i></i></span><span class=\"li-ray li-r3\"><i></i></span><span class=\"li-ray li-r4\"><i></i></span></div><div class=\"li-logo\">{{image:logo|text}}</div></div></div>",
    "css": ".li{position:relative;width:1920px;height:1080px;overflow:hidden}\n.li-strips{position:absolute;inset:0;display:flex}\n.li-strips i{display:block;flex:none;width:163px;margin-right:-3px;height:100%;background:radial-gradient(ellipse 60% 70% at 50% 50%,var(--panel-l) 0%,var(--panel) 55%,var(--panel-d) 120%);background-size:1920px 1080px}\n.li-strips i:nth-child(1){background-position:-0px 0}\n.li-strips i:nth-child(2){background-position:-160px 0}\n.li-strips i:nth-child(3){background-position:-320px 0}\n.li-strips i:nth-child(4){background-position:-480px 0}\n.li-strips i:nth-child(5){background-position:-640px 0}\n.li-strips i:nth-child(6){background-position:-800px 0}\n.li-strips i:nth-child(7){background-position:-960px 0}\n.li-strips i:nth-child(8){background-position:-1120px 0}\n.li-strips i:nth-child(9){background-position:-1280px 0}\n.li-strips i:nth-child(10){background-position:-1440px 0}\n.li-strips i:nth-child(11){background-position:-1600px 0}\n.li-strips i:nth-child(12){background-position:-1760px 0}\n.li-mid{position:absolute;inset:0;display:flex;align-items:center;justify-content:center}\n.li-logo{position:relative;display:flex;align-items:center;justify-content:center}\n.li-logo .pkg-fallback{display:block;font:900 112px/1 Montserrat,\"MCE Archivo\",Arial,sans-serif;color:var(--ink);text-align:center;text-transform:uppercase;white-space:nowrap}\n.li-logo .pkg-img{max-width:640px;max-height:380px}\n.li-rays{position:absolute;left:50%;top:50%;width:0;height:0}\n.li-ray{position:absolute;left:0;top:-4px;width:270px;height:8px;transform-origin:0 50%}\n.li-r1{transform:rotate(-27deg) translateX(300px)}\n.li-r2{transform:rotate(27deg) translateX(300px)}\n.li-r3{transform:rotate(153deg) translateX(300px)}\n.li-r4{transform:rotate(207deg) translateX(300px)}\n.li-ray i{display:block;width:100%;height:100%;background:var(--ink);border-radius:4px}",
    "animation": {
      "in": [
        {
          "sel": ".li-strips i:nth-child(odd)",
          "from": {
            "scaleY": 0,
            "transformOrigin": "50% 0%"
          },
          "to": {
            "scaleY": 1
          },
          "d": 0.5,
          "e": "power3.inOut",
          "s": 0.02,
          "at": 0
        },
        {
          "sel": ".li-strips i:nth-child(even)",
          "from": {
            "scaleY": 0,
            "transformOrigin": "50% 0%"
          },
          "to": {
            "scaleY": 1
          },
          "d": 0.5,
          "e": "power3.inOut",
          "s": 0.02,
          "at": 0.12
        },
        {
          "sel": ".li-logo",
          "from": {
            "scale": 0.4,
            "opacity": 0
          },
          "to": {
            "scale": 1,
            "opacity": 1
          },
          "d": 0.6,
          "e": "back.out(1.8)",
          "at": 0.3
        },
        {
          "sel": ".li-ray i",
          "from": {
            "scaleX": 0,
            "transformOrigin": "0% 50%"
          },
          "to": {
            "scaleX": 1
          },
          "d": 0.6,
          "e": "expo.out",
          "s": 0,
          "at": 0.42
        }
      ],
      "out": [
        {
          "sel": ".li-ray i",
          "to": {
            "scaleX": 0,
            "transformOrigin": "100% 50%"
          },
          "d": 0.35,
          "e": "power2.in",
          "s": 0,
          "at": 0
        },
        {
          "sel": ".li-logo",
          "to": {
            "scale": 0.6,
            "opacity": 0
          },
          "d": 0.4,
          "e": "power2.in",
          "at": 0.1
        },
        {
          "sel": ".li-strips i:nth-child(odd)",
          "to": {
            "scaleY": 0,
            "transformOrigin": "50% 100%"
          },
          "d": 0.45,
          "e": "power3.inOut",
          "s": 0.02,
          "at": 0.2
        },
        {
          "sel": ".li-strips i:nth-child(even)",
          "to": {
            "scaleY": 0,
            "transformOrigin": "50% 100%"
          },
          "d": 0.45,
          "e": "power3.inOut",
          "s": 0.02,
          "at": 0.32
        }
      ]
    }
  },
  {
    "format": "mce-graphic@1",
    "id": "logo-retro-screen",
    "version": 1,
    "name": "Logo Intro · Retro Screen",
    "category": "branding",
    "tags": [
      "Logo",
      "Intro",
      "Retro",
      "Full screen"
    ],
    "addedAt": "2026-11-05",
    "description": "Full-screen logo sting like an old TV switching on: a bright line opens into a flash, the logo settles with scan lines and a soft flicker, then the screen switches off",
    "color": "#0b0d12",
    "hold": 3,
    "placement": {
      "x": 0,
      "y": 0,
      "scale": 1
    },
    "fields": [
      {
        "key": "logo",
        "label": "Logo",
        "type": "image",
        "default": ""
      },
      {
        "key": "text",
        "label": "Logo text (shown when no logo is picked; type | for a new line)",
        "type": "text",
        "default": "YOUR|LOGO|HERE"
      },
      {
        "key": "bg",
        "label": "Background colour",
        "type": "color",
        "default": "#0b0d12",
        "shades": true
      },
      {
        "key": "ink",
        "label": "Text colour",
        "type": "color",
        "default": "#f2f2f2"
      },
      {
        "key": "glow",
        "label": "Glow colour",
        "type": "color",
        "default": "#bcd6ff"
      }
    ],
    "html": "<div class=\"rs pkg-fullscreen\"><div class=\"rs-bg\"></div><svg class=\"rs-svg\" viewBox=\"0 0 1920 1080\" aria-hidden=\"true\"><path d=\"M70 38 640 346\"/><path d=\"M1850 38 1280 346\"/><path d=\"M70 1042 640 734\"/><path d=\"M1850 1042 1280 734\"/></svg><div class=\"rs-mid\"><div class=\"rs-logo\">{{image:logo|text}}</div></div><div class=\"rs-flash\"></div><div class=\"rs-beam\"></div><div class=\"rs-scan\"></div><div class=\"rs-vig\"></div></div>",
    "css": ".rs{position:relative;width:1920px;height:1080px;overflow:hidden}\n.rs-bg{position:absolute;inset:0;background:radial-gradient(ellipse 70% 65% at 50% 48%,var(--bg-l) 0%,var(--bg) 60%,var(--bg-d) 110%)}\n.rs-svg{position:absolute;inset:0;width:100%;height:100%}\n.rs-svg path{fill:none;stroke:var(--ink);stroke-width:5;stroke-linecap:round;opacity:.4}\n.rs-mid{position:absolute;inset:0;display:flex;align-items:center;justify-content:center}\n.rs-logo{position:relative;display:flex;align-items:center;justify-content:center}\n.rs-logo .pkg-fallback{display:block;font:700 150px/.98 Roboto,Arial,sans-serif;color:var(--ink);text-align:center;text-transform:uppercase;white-space:nowrap;text-shadow:-4px 0 rgba(255,70,70,.45),4px 0 rgba(70,150,255,.45),0 0 28px var(--glow)}\n.rs-logo .pkg-img{max-width:760px;max-height:440px;filter:drop-shadow(0 0 26px var(--glow))}\n.rs-flash{position:absolute;left:50%;top:50%;width:1400px;height:900px;margin:-450px 0 0 -700px;background:radial-gradient(ellipse 50% 50% at 50% 50%,#ffffff 0%,var(--glow) 22%,rgba(0,0,0,0) 62%);opacity:0;mix-blend-mode:screen;pointer-events:none}\n.rs-beam{position:absolute;left:0;top:50%;width:100%;height:10px;margin-top:-5px;background:linear-gradient(90deg,rgba(0,0,0,0) 0%,var(--glow) 25%,#ffffff 50%,var(--glow) 75%,rgba(0,0,0,0) 100%);box-shadow:0 0 40px 10px var(--glow);opacity:0}\n.rs-scan{position:absolute;inset:0;background:repeating-linear-gradient(180deg,rgba(0,0,0,.34) 0 2px,rgba(0,0,0,0) 2px 6px);animation:mceRsRoll 6s linear infinite;pointer-events:none}\n.rs-vig{position:absolute;inset:0;background:radial-gradient(ellipse 75% 70% at 50% 50%,rgba(0,0,0,0) 55%,rgba(0,0,0,.65) 100%);pointer-events:none}\n@keyframes mceRsRoll{0%{background-position:0 0}100%{background-position:0 120px}}",
    "animation": {
      "in": [
        [
          ".rs-bg",
          "fade",
          0,
          {
            "d": 0.3
          }
        ],
        {
          "sel": ".rs-beam",
          "from": {
            "scaleX": 0,
            "scaleY": 1,
            "opacity": 1
          },
          "to": {
            "scaleX": 1
          },
          "d": 0.32,
          "e": "power3.out",
          "at": 0.05
        },
        {
          "sel": ".rs-beam",
          "to": {
            "scaleY": 40,
            "opacity": 0
          },
          "d": 0.45,
          "e": "power2.out",
          "at": 0.37
        },
        {
          "sel": ".rs-flash",
          "from": {
            "opacity": 0,
            "scale": 0.3
          },
          "to": {
            "opacity": 1,
            "scale": 1.15
          },
          "d": 0.3,
          "e": "power2.out",
          "at": 0.32
        },
        {
          "sel": ".rs-flash",
          "to": {
            "opacity": 0,
            "scale": 1.5
          },
          "d": 1,
          "e": "power2.out",
          "at": 0.65
        },
        {
          "sel": ".rs-logo",
          "from": {
            "scaleY": 0.02,
            "scaleX": 1.25,
            "opacity": 0,
            "filter": "brightness(3) blur(8px)"
          },
          "to": {
            "scaleY": 1,
            "scaleX": 1,
            "opacity": 1,
            "filter": "brightness(1) blur(0px)"
          },
          "d": 0.7,
          "e": "expo.out",
          "at": 0.4
        },
        [
          ".rs-svg path",
          "draw",
          0.75,
          {
            "d": 0.9
          }
        ]
      ],
      "out": [
        {
          "sel": ".rs-svg path",
          "to": {
            "opacity": 0
          },
          "d": 0.25,
          "at": 0
        },
        {
          "sel": ".rs-logo",
          "to": {
            "scaleY": 0.02,
            "filter": "brightness(3) blur(2px)"
          },
          "d": 0.18,
          "e": "power2.in",
          "at": 0.05
        },
        {
          "sel": ".rs-logo",
          "to": {
            "scaleX": 0,
            "opacity": 0
          },
          "d": 0.16,
          "e": "power2.in",
          "at": 0.23
        },
        {
          "sel": ".rs-beam",
          "from": {
            "scaleX": 1,
            "scaleY": 1,
            "opacity": 1
          },
          "to": {
            "scaleX": 0
          },
          "d": 0.28,
          "e": "power2.in",
          "at": 0.23
        },
        {
          "sel": ".rs-bg",
          "to": {
            "opacity": 0
          },
          "d": 0.3,
          "at": 0.45
        },
        {
          "sel": ".rs-scan, .rs-vig",
          "to": {
            "opacity": 0
          },
          "d": 0.3,
          "at": 0.45
        }
      ],
      "ambient": [
        {
          "sel": ".rs-logo",
          "to": {
            "opacity": 0.86
          },
          "d": 0.06,
          "yoyo": true,
          "repeat": -1,
          "repeatDelay": 2.4,
          "e": "none"
        }
      ]
    }
  },
  {
    "format": "mce-graphic@1",
    "id": "social-handles-row",
    "version": 1,
    "name": "Social Handles Row",
    "category": "social",
    "tags": [
      "Social",
      "Handles",
      "Follow"
    ],
    "addedAt": "2026-11-05",
    "description": "Up to four social icons with your handles in one clean row along the bottom. Each one springs up in turn and drops away the same way",
    "color": "#ffffff",
    "hold": 10,
    "placement": {
      "x": 120,
      "y": 70,
      "scale": 1
    },
    "fields": [
      {
        "key": "brand1",
        "label": "Platform 1",
        "type": "select",
        "default": "instagram",
        "options": [
          {
            "value": "",
            "label": "None"
          },
          {
            "value": "facebook",
            "label": "Facebook"
          },
          {
            "value": "instagram",
            "label": "Instagram"
          },
          {
            "value": "youtube",
            "label": "YouTube"
          },
          {
            "value": "x",
            "label": "X"
          },
          {
            "value": "tiktok",
            "label": "TikTok"
          },
          {
            "value": "whatsapp",
            "label": "WhatsApp"
          },
          {
            "value": "telegram",
            "label": "Telegram"
          },
          {
            "value": "threads",
            "label": "Threads"
          },
          {
            "value": "twitch",
            "label": "Twitch"
          }
        ]
      },
      {
        "key": "handle1",
        "label": "Handle 1",
        "type": "text",
        "default": "@yourchurch"
      },
      {
        "key": "brand2",
        "label": "Platform 2",
        "type": "select",
        "default": "tiktok",
        "options": [
          {
            "value": "",
            "label": "None"
          },
          {
            "value": "facebook",
            "label": "Facebook"
          },
          {
            "value": "instagram",
            "label": "Instagram"
          },
          {
            "value": "youtube",
            "label": "YouTube"
          },
          {
            "value": "x",
            "label": "X"
          },
          {
            "value": "tiktok",
            "label": "TikTok"
          },
          {
            "value": "whatsapp",
            "label": "WhatsApp"
          },
          {
            "value": "telegram",
            "label": "Telegram"
          },
          {
            "value": "threads",
            "label": "Threads"
          },
          {
            "value": "twitch",
            "label": "Twitch"
          }
        ]
      },
      {
        "key": "handle2",
        "label": "Handle 2",
        "type": "text",
        "default": "@yourchurch"
      },
      {
        "key": "brand3",
        "label": "Platform 3",
        "type": "select",
        "default": "x",
        "options": [
          {
            "value": "",
            "label": "None"
          },
          {
            "value": "facebook",
            "label": "Facebook"
          },
          {
            "value": "instagram",
            "label": "Instagram"
          },
          {
            "value": "youtube",
            "label": "YouTube"
          },
          {
            "value": "x",
            "label": "X"
          },
          {
            "value": "tiktok",
            "label": "TikTok"
          },
          {
            "value": "whatsapp",
            "label": "WhatsApp"
          },
          {
            "value": "telegram",
            "label": "Telegram"
          },
          {
            "value": "threads",
            "label": "Threads"
          },
          {
            "value": "twitch",
            "label": "Twitch"
          }
        ]
      },
      {
        "key": "handle3",
        "label": "Handle 3",
        "type": "text",
        "default": "@yourchurch"
      },
      {
        "key": "brand4",
        "label": "Platform 4",
        "type": "select",
        "default": "",
        "options": [
          {
            "value": "",
            "label": "None"
          },
          {
            "value": "facebook",
            "label": "Facebook"
          },
          {
            "value": "instagram",
            "label": "Instagram"
          },
          {
            "value": "youtube",
            "label": "YouTube"
          },
          {
            "value": "x",
            "label": "X"
          },
          {
            "value": "tiktok",
            "label": "TikTok"
          },
          {
            "value": "whatsapp",
            "label": "WhatsApp"
          },
          {
            "value": "telegram",
            "label": "Telegram"
          },
          {
            "value": "threads",
            "label": "Threads"
          },
          {
            "value": "twitch",
            "label": "Twitch"
          }
        ]
      },
      {
        "key": "handle4",
        "label": "Handle 4",
        "type": "text",
        "default": "@yourchurch"
      },
      {
        "key": "ink",
        "label": "Text and icon colour",
        "type": "color",
        "default": "#ffffff"
      }
    ],
    "html": "<div class=\"sb\">{{#brand1}}<span class=\"sb-item\">{{brands:brand1}}<span class=\"sb-h\">{{handle1}}</span></span>{{/brand1}}{{#brand2}}<span class=\"sb-item\">{{brands:brand2}}<span class=\"sb-h\">{{handle2}}</span></span>{{/brand2}}{{#brand3}}<span class=\"sb-item\">{{brands:brand3}}<span class=\"sb-h\">{{handle3}}</span></span>{{/brand3}}{{#brand4}}<span class=\"sb-item\">{{brands:brand4}}<span class=\"sb-h\">{{handle4}}</span></span>{{/brand4}}</div>",
    "css": ".sb{display:flex;align-items:center;gap:56px;padding:12px 4px}\n.sb-item{display:inline-flex;align-items:center;gap:14px;color:var(--ink);font:700 32px/1 Roboto,Arial,sans-serif;white-space:nowrap;text-shadow:0 2px 8px rgba(0,0,0,.45)}\n.sb-item .ic{width:36px;height:36px;color:var(--ink);filter:drop-shadow(0 2px 6px rgba(0,0,0,.45))}",
    "animation": {
      "in": [
        {
          "sel": ".sb-item",
          "from": {
            "y": 80,
            "opacity": 0
          },
          "to": {
            "y": 0,
            "opacity": 1
          },
          "d": 0.55,
          "e": "back.out(1.7)",
          "s": 0.14,
          "at": 0
        }
      ],
      "out": [
        {
          "sel": ".sb-item",
          "to": {
            "y": 80,
            "opacity": 0
          },
          "d": 0.4,
          "e": "power2.in",
          "s": 0.1,
          "at": 0
        }
      ]
    }
  },
  {
    "format": "mce-graphic@1",
    "id": "follow-photo-stack",
    "version": 1,
    "name": "Follow Us · Photo Stack",
    "category": "social",
    "tags": [
      "Social",
      "Follow",
      "Photos",
      "Instagram"
    ],
    "addedAt": "2026-11-05",
    "description": "Three photo cards fly in and pile up with your handle underneath. While it's on screen the top cards keep fanning apart and back together",
    "color": "#f2f2f2",
    "hold": 8,
    "placement": {
      "x": 120,
      "y": 80,
      "scale": 1
    },
    "fields": [
      {
        "key": "handle",
        "label": "Handle",
        "type": "text",
        "default": "@yourchurch"
      },
      {
        "key": "brand",
        "label": "Platform icon",
        "type": "select",
        "default": "instagram",
        "options": [
          {
            "value": "",
            "label": "None"
          },
          {
            "value": "facebook",
            "label": "Facebook"
          },
          {
            "value": "instagram",
            "label": "Instagram"
          },
          {
            "value": "youtube",
            "label": "YouTube"
          },
          {
            "value": "x",
            "label": "X"
          },
          {
            "value": "tiktok",
            "label": "TikTok"
          },
          {
            "value": "whatsapp",
            "label": "WhatsApp"
          },
          {
            "value": "telegram",
            "label": "Telegram"
          },
          {
            "value": "threads",
            "label": "Threads"
          },
          {
            "value": "twitch",
            "label": "Twitch"
          }
        ]
      },
      {
        "key": "photo1",
        "label": "Photo 1 (front)",
        "type": "image",
        "default": ""
      },
      {
        "key": "photo2",
        "label": "Photo 2",
        "type": "image",
        "default": ""
      },
      {
        "key": "photo3",
        "label": "Photo 3 (back)",
        "type": "image",
        "default": ""
      },
      {
        "key": "placeholder",
        "label": "Text on cards without a photo (type | for a new line)",
        "type": "text",
        "default": "YOUR|PHOTO|HERE"
      },
      {
        "key": "card",
        "label": "Card colour",
        "type": "color",
        "default": "#f2f2f2"
      },
      {
        "key": "cardInk",
        "label": "Card text colour",
        "type": "color",
        "default": "#111111"
      },
      {
        "key": "ink",
        "label": "Handle colour",
        "type": "color",
        "default": "#ffffff"
      }
    ],
    "html": "<div class=\"fc\"><div class=\"fc-pile\"><div class=\"fc-card fc-c3\"><div class=\"fc-pic\">{{image:photo3|placeholder}}</div></div><div class=\"fc-card fc-c2\"><div class=\"fc-pic\">{{image:photo2|placeholder}}</div></div><div class=\"fc-card fc-c1\"><div class=\"fc-pic\">{{image:photo1|placeholder}}</div></div></div><div class=\"fc-handle\">{{brands:brand}}<span>{{handle}}</span></div></div>",
    "css": ".fc{display:inline-flex;flex-direction:column;align-items:center;padding:30px 150px 0}\n.fc-pile{position:relative;width:250px;height:210px}\n.fc-card{position:absolute;left:0;top:0;width:250px;height:210px;padding:10px;background:var(--card);border-radius:14px;box-shadow:0 8px 22px rgba(0,0,0,.3)}\n.fc-c1{transform:rotate(-3deg)}.fc-c2{transform:rotate(5deg)}.fc-c3{transform:rotate(10deg)}\n.fc-pic{width:100%;height:100%;border-radius:8px;overflow:hidden;display:flex;align-items:center;justify-content:center}\n.fc-pic .pkg-img{width:100%;height:100%;max-width:none;max-height:none;object-fit:cover}\n.fc-pic .pkg-fallback{font:900 38px/.95 Roboto,Arial,sans-serif;color:var(--cardInk);text-align:center;text-transform:uppercase}\n.fc-handle{display:inline-flex;align-items:center;gap:10px;margin-top:22px;color:var(--ink);font:700 32px/1 Roboto,Arial,sans-serif;white-space:nowrap;text-shadow:0 2px 8px rgba(0,0,0,.45)}\n.fc-handle .ic{width:34px;height:34px;color:var(--ink)}",
    "animation": {
      "in": [
        {
          "sel": ".fc-c1",
          "from": {
            "x": 560,
            "rotation": 28,
            "opacity": 0
          },
          "to": {
            "x": 0,
            "rotation": -3,
            "opacity": 1
          },
          "d": 0.65,
          "e": "back.out(1.2)",
          "at": 0
        },
        {
          "sel": ".fc-c2",
          "from": {
            "x": 560,
            "rotation": 34,
            "opacity": 0
          },
          "to": {
            "x": 0,
            "rotation": 5,
            "opacity": 1
          },
          "d": 0.65,
          "e": "back.out(1.2)",
          "at": 0.18
        },
        {
          "sel": ".fc-c3",
          "from": {
            "x": 560,
            "rotation": 40,
            "opacity": 0
          },
          "to": {
            "x": 0,
            "rotation": 10,
            "opacity": 1
          },
          "d": 0.65,
          "e": "back.out(1.2)",
          "at": 0.34
        },
        {
          "sel": ".fc-handle",
          "from": {
            "y": 30,
            "opacity": 0
          },
          "to": {
            "y": 0,
            "opacity": 1
          },
          "d": 0.5,
          "e": "power3.out",
          "at": 0.75
        }
      ],
      "out": [
        {
          "sel": ".fc-handle",
          "to": {
            "y": 30,
            "opacity": 0
          },
          "d": 0.3,
          "e": "power2.in",
          "at": 0
        },
        {
          "sel": ".fc-card",
          "to": {
            "y": 320,
            "rotation": 18,
            "opacity": 0
          },
          "d": 0.5,
          "e": "power2.in",
          "s": 0.08,
          "at": 0.1
        }
      ],
      "ambient": [
        {
          "sel": ".fc-c1",
          "to": {
            "x": -135,
            "rotation": -7
          },
          "d": 0.55,
          "e": "power2.inOut",
          "yoyo": true,
          "repeat": -1,
          "repeatDelay": 1.6
        },
        {
          "sel": ".fc-c2",
          "to": {
            "x": 120,
            "rotation": 4
          },
          "d": 0.55,
          "e": "power2.inOut",
          "yoyo": true,
          "repeat": -1,
          "repeatDelay": 1.6
        }
      ]
    }
  },
  {
    "format": "mce-graphic@1",
    "id": "typewriter-title",
    "version": 1,
    "name": "Typewriter Title",
    "category": "announcements",
    "tags": [
      "Title",
      "Typewriter",
      "Announcement"
    ],
    "addedAt": "2026-11-05",
    "description": "A title types itself out letter by letter behind a blinking cursor, then deletes itself when you take it off",
    "color": "#ffffff",
    "hold": 6,
    "placement": {
      "x": 120,
      "y": 120,
      "scale": 1
    },
    "fields": [
      {
        "key": "text",
        "label": "Title (press Enter or type | for a new line)",
        "type": "text",
        "default": "Your title goes here",
        "multiline": true
      },
      {
        "key": "size",
        "label": "Text size",
        "type": "select",
        "default": "m",
        "options": [
          {
            "value": "s",
            "label": "Small"
          },
          {
            "value": "m",
            "label": "Medium"
          },
          {
            "value": "l",
            "label": "Large"
          }
        ]
      },
      {
        "key": "ink",
        "label": "Text colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "cursor",
        "label": "Cursor colour",
        "type": "color",
        "default": "#ffffff"
      }
    ],
    "html": "<div class=\"tw tw-sz-{{size}}\"><span class=\"tw-text\">{{text|chars}}</span><span class=\"tw-cur\"></span></div>",
    "css": ".tw{display:inline-block;font:700 56px/1.2 Roboto,Arial,sans-serif;color:var(--ink);text-shadow:0 2px 10px rgba(0,0,0,.45);white-space:nowrap;padding:8px 4px}\n.tw-sz-s{font-size:40px}.tw-sz-l{font-size:78px}\n.tw-text{font-size:0}\n.tw-text .w{font-size:var(--tw-fs,56px)}\n.tw-sz-s .tw-text .w{--tw-fs:40px}.tw-sz-l .tw-text .w{--tw-fs:78px}\n.tw-text br{font-size:var(--tw-fs,56px)}\n.tw-text .w + .w .ch:first-child{margin-left:.26em}\n.tw-cur{display:inline-block;width:.5em;height:1em;margin-left:.08em;vertical-align:-.12em;background:var(--cursor);animation:mceTwBlink 1s steps(1,end) infinite}\n@keyframes mceTwBlink{0%{opacity:1}50%{opacity:0}100%{opacity:1}}",
    "animation": {
      "in": [
        {
          "sel": ".tw-cur",
          "from": {
            "opacity": 0
          },
          "to": {
            "opacity": 1
          },
          "d": 0.01,
          "at": 0
        },
        {
          "sel": ".tw-text .ch",
          "from": {
            "display": "none"
          },
          "to": {
            "display": "inline"
          },
          "d": 0.01,
          "e": "none",
          "s": 0.075,
          "sa": 2.4,
          "at": 0.35
        }
      ],
      "out": [
        {
          "sel": ".tw-text .ch",
          "to": {
            "display": "none"
          },
          "d": 0.01,
          "e": "none",
          "s": 0.035,
          "sa": 1.1,
          "fromEnd": true,
          "at": 0
        },
        {
          "sel": ".tw-cur",
          "to": {
            "opacity": 0
          },
          "d": 0.01,
          "at": 1.25
        }
      ]
    }
  },
  {
    "format": "mce-graphic@1",
    "id": "corner-logo-turn",
    "version": 1,
    "name": "Corner Logo · Turning Badge",
    "category": "branding",
    "tags": [
      "Logo",
      "Corner",
      "Watermark",
      "Rotate",
      "Spin"
    ],
    "addedAt": "2026-11-05",
    "description": "Your logo on a small card in a corner of the screen. It turns like a sign and rests between turns, keeps turning, rotates round, or stays still",
    "color": "#1e3a8a",
    "hold": 0,
    "placement": {
      "x": 0,
      "y": 0,
      "scale": 1
    },
    "fields": [
      {
        "key": "logo",
        "label": "Logo",
        "type": "image",
        "default": ""
      },
      {
        "key": "text",
        "label": "Logo text (shown when no logo is picked; type | for a new line)",
        "type": "text",
        "default": "LOGO"
      },
      {
        "key": "motion",
        "label": "Motion",
        "type": "select",
        "default": "turn",
        "options": [
          {
            "value": "turn",
            "label": "Turn and rest (like a sign)"
          },
          {
            "value": "spin",
            "label": "Keep turning (3D)"
          },
          {
            "value": "rotate",
            "label": "Rotate round (flat)"
          },
          {
            "value": "still",
            "label": "Stay still"
          }
        ]
      },
      {
        "key": "speed",
        "label": "Turn speed",
        "type": "select",
        "default": "normal",
        "options": [
          {
            "value": "slow",
            "label": "Slow"
          },
          {
            "value": "normal",
            "label": "Normal"
          },
          {
            "value": "fast",
            "label": "Fast"
          }
        ]
      },
      {
        "key": "corner",
        "label": "Corner",
        "type": "select",
        "default": "tr",
        "options": [
          {
            "value": "tr",
            "label": "Top right"
          },
          {
            "value": "tl",
            "label": "Top left"
          },
          {
            "value": "br",
            "label": "Bottom right"
          },
          {
            "value": "bl",
            "label": "Bottom left"
          }
        ]
      },
      {
        "key": "size",
        "label": "Size",
        "type": "select",
        "default": "m",
        "options": [
          {
            "value": "s",
            "label": "Small"
          },
          {
            "value": "m",
            "label": "Medium"
          },
          {
            "value": "l",
            "label": "Large"
          }
        ]
      },
      {
        "key": "shape",
        "label": "Card",
        "type": "select",
        "default": "square",
        "options": [
          {
            "value": "square",
            "label": "Square card"
          },
          {
            "value": "circle",
            "label": "Round card"
          },
          {
            "value": "none",
            "label": "No card (logo only)"
          }
        ]
      },
      {
        "key": "card",
        "label": "Card colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "ink",
        "label": "Logo text colour",
        "type": "color",
        "default": "#1e3a8a"
      }
    ],
    "html": "<div class=\"cl pkg-fullscreen cl-c-{{corner}} cl-s-{{size}} cl-m-{{motion}} cl-v-{{speed}} cl-sh-{{shape}}\"><div class=\"cl-pos\"><div class=\"cl-persp\"><div class=\"cl-card\"><div class=\"cl-face cl-front\"><div class=\"cl-in\">{{image:logo|text}}</div></div><div class=\"cl-face cl-back\"><div class=\"cl-in\">{{image:logo|text}}</div></div></div></div></div></div>",
    "css": ".cl{position:relative;width:1920px;height:1080px;--sz:132px}\n.cl-s-s{--sz:96px}\n.cl-s-l{--sz:180px}\n.cl-pos{position:absolute}\n.cl-c-tr .cl-pos{top:44px;right:52px}\n.cl-c-tl .cl-pos{top:44px;left:52px}\n.cl-c-br .cl-pos{bottom:52px;right:52px}\n.cl-c-bl .cl-pos{bottom:52px;left:52px}\n.cl-persp{width:var(--sz);height:calc(var(--sz) * 1.08);perspective:700px}\n.cl-card{position:relative;width:100%;height:100%;transform-style:preserve-3d}\n.cl-face{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:var(--card);border-radius:8px;box-shadow:0 6px 18px rgba(0,0,0,.28);backface-visibility:hidden;-webkit-backface-visibility:hidden}\n.cl-back{transform:rotateY(180deg)}\n.cl-sh-circle .cl-persp{height:var(--sz)}\n.cl-sh-circle .cl-face{border-radius:50%}\n.cl-sh-none .cl-face{background:transparent;box-shadow:none}\n.cl-in{width:84%;height:84%;display:flex;align-items:center;justify-content:center}\n.cl-sh-circle .cl-in{width:76%;height:76%}\n.cl-sh-none .cl-in{width:100%;height:100%}\n.cl-in .pkg-img{width:100%;height:100%;object-fit:contain}\n.cl-in .pkg-fallback{display:block;font:900 calc(var(--sz) * .22)/1 Montserrat,\"MCE Archivo\",Arial,sans-serif;color:var(--ink);text-align:center;text-transform:uppercase;white-space:nowrap}",
    "animation": {
      "in": [
        {
          "sel": ".cl-card",
          "from": {
            "rotationY": -100,
            "scale": 0.6,
            "opacity": 0
          },
          "to": {
            "rotationY": 0,
            "scale": 1,
            "opacity": 1
          },
          "d": 0.85,
          "e": "back.out(1.4)",
          "at": 0
        }
      ],
      "out": [
        {
          "sel": ".cl-card",
          "to": {
            "rotationY": 100,
            "scale": 0.6,
            "opacity": 0
          },
          "d": 0.45,
          "e": "power2.in",
          "at": 0
        }
      ],
      "ambient": [
        {
          "sel": ".cl-m-turn.cl-v-slow .cl-card",
          "to": {
            "rotationY": 360
          },
          "d": 2.2,
          "e": "power2.inOut",
          "repeat": -1,
          "repeatDelay": 3
        },
        {
          "sel": ".cl-m-turn.cl-v-normal .cl-card",
          "to": {
            "rotationY": 360
          },
          "d": 1.6,
          "e": "power2.inOut",
          "repeat": -1,
          "repeatDelay": 2
        },
        {
          "sel": ".cl-m-turn.cl-v-fast .cl-card",
          "to": {
            "rotationY": 360
          },
          "d": 1.1,
          "e": "power2.inOut",
          "repeat": -1,
          "repeatDelay": 1.2
        },
        {
          "sel": ".cl-m-spin.cl-v-slow .cl-card",
          "to": {
            "rotationY": 360
          },
          "d": 6,
          "e": "none",
          "repeat": -1
        },
        {
          "sel": ".cl-m-spin.cl-v-normal .cl-card",
          "to": {
            "rotationY": 360
          },
          "d": 4,
          "e": "none",
          "repeat": -1
        },
        {
          "sel": ".cl-m-spin.cl-v-fast .cl-card",
          "to": {
            "rotationY": 360
          },
          "d": 2.4,
          "e": "none",
          "repeat": -1
        },
        {
          "sel": ".cl-m-rotate.cl-v-slow .cl-card",
          "to": {
            "rotation": 360
          },
          "d": 12,
          "e": "none",
          "repeat": -1
        },
        {
          "sel": ".cl-m-rotate.cl-v-normal .cl-card",
          "to": {
            "rotation": 360
          },
          "d": 8,
          "e": "none",
          "repeat": -1
        },
        {
          "sel": ".cl-m-rotate.cl-v-fast .cl-card",
          "to": {
            "rotation": 360
          },
          "d": 4,
          "e": "none",
          "repeat": -1
        }
      ]
    }
  },
  {
    "format": "mce-graphic@1",
    "id": "border-text-loop",
    "version": 1,
    "name": "Border Text Loop",
    "category": "announcements",
    "tags": [
      "Starting soon",
      "Welcome",
      "Be right back",
      "Full screen"
    ],
    "addedAt": "2026-11-05",
    "description": "Your words run all the way round the edge of the screen in a loop, with a moving dashed frame inside. Good for Starting soon, Welcome or Be right back",
    "color": "#ffffff",
    "hold": 0,
    "placement": {
      "x": 0,
      "y": 0,
      "scale": 1
    },
    "fields": [
      {
        "key": "text",
        "label": "Words",
        "type": "text",
        "default": "STARTING SOON!"
      },
      {
        "key": "repeats",
        "label": "How many times the words repeat",
        "type": "select",
        "default": "16",
        "options": [
          {
            "value": "8",
            "label": "8 times"
          },
          {
            "value": "12",
            "label": "12 times"
          },
          {
            "value": "16",
            "label": "16 times (fits about 15 letters)"
          },
          {
            "value": "20",
            "label": "20 times"
          }
        ]
      },
      {
        "key": "speed",
        "label": "Speed",
        "type": "select",
        "default": "30s",
        "options": [
          {
            "value": "50s",
            "label": "Slow"
          },
          {
            "value": "30s",
            "label": "Normal"
          },
          {
            "value": "16s",
            "label": "Fast"
          }
        ]
      },
      {
        "key": "frame",
        "label": "Inner frame",
        "type": "select",
        "default": "dashed",
        "options": [
          {
            "value": "dashed",
            "label": "Moving dashes"
          },
          {
            "value": "solid",
            "label": "Solid line"
          },
          {
            "value": "none",
            "label": "No frame"
          }
        ]
      },
      {
        "key": "ink",
        "label": "Colour",
        "type": "color",
        "default": "#ffffff"
      }
    ],
    "html": "<div class=\"bl pkg-fullscreen bl-r{{repeats}} bl-f-{{frame}}\"><svg class=\"bl-svg\" viewBox=\"0 0 1920 1080\" width=\"1920\" height=\"1080\" aria-hidden=\"true\"><defs><path id=\"bl-path\" d=\"M110 66H1810A44 44 0 0 1 1854 110V970A44 44 0 0 1 1810 1014H110A44 44 0 0 1 66 970V110A44 44 0 0 1 110 66Z\"/></defs><path class=\"bl-frame\" d=\"M122 88H1798A34 34 0 0 1 1832 122V958A34 34 0 0 1 1798 992H122A34 34 0 0 1 88 958V122A34 34 0 0 1 122 88Z\"/><g class=\"bl-words\"><text class=\"bl-t bl-n8\"><textPath href=\"#bl-path\" startOffset=\"0\" textLength=\"5396.5\" lengthAdjust=\"spacing\">{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan><animate attributeName=\"startOffset\" from=\"0\" to=\"5396.5\" dur=\"{{speed}}\" repeatCount=\"indefinite\"/></textPath></text><text class=\"bl-t bl-n8\"><textPath href=\"#bl-path\" startOffset=\"-5396.5\" textLength=\"5396.5\" lengthAdjust=\"spacing\">{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan><animate attributeName=\"startOffset\" from=\"-5396.5\" to=\"0\" dur=\"{{speed}}\" repeatCount=\"indefinite\"/></textPath></text><text class=\"bl-t bl-n12\"><textPath href=\"#bl-path\" startOffset=\"0\" textLength=\"5396.5\" lengthAdjust=\"spacing\">{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan><animate attributeName=\"startOffset\" from=\"0\" to=\"5396.5\" dur=\"{{speed}}\" repeatCount=\"indefinite\"/></textPath></text><text class=\"bl-t bl-n12\"><textPath href=\"#bl-path\" startOffset=\"-5396.5\" textLength=\"5396.5\" lengthAdjust=\"spacing\">{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan><animate attributeName=\"startOffset\" from=\"-5396.5\" to=\"0\" dur=\"{{speed}}\" repeatCount=\"indefinite\"/></textPath></text><text class=\"bl-t bl-n16\"><textPath href=\"#bl-path\" startOffset=\"0\" textLength=\"5396.5\" lengthAdjust=\"spacing\">{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan><animate attributeName=\"startOffset\" from=\"0\" to=\"5396.5\" dur=\"{{speed}}\" repeatCount=\"indefinite\"/></textPath></text><text class=\"bl-t bl-n16\"><textPath href=\"#bl-path\" startOffset=\"-5396.5\" textLength=\"5396.5\" lengthAdjust=\"spacing\">{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan><animate attributeName=\"startOffset\" from=\"-5396.5\" to=\"0\" dur=\"{{speed}}\" repeatCount=\"indefinite\"/></textPath></text><text class=\"bl-t bl-n20\"><textPath href=\"#bl-path\" startOffset=\"0\" textLength=\"5396.5\" lengthAdjust=\"spacing\">{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan><animate attributeName=\"startOffset\" from=\"0\" to=\"5396.5\" dur=\"{{speed}}\" repeatCount=\"indefinite\"/></textPath></text><text class=\"bl-t bl-n20\"><textPath href=\"#bl-path\" startOffset=\"-5396.5\" textLength=\"5396.5\" lengthAdjust=\"spacing\">{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan>{{text}}<tspan class=\"bl-dot\"> • </tspan><animate attributeName=\"startOffset\" from=\"-5396.5\" to=\"0\" dur=\"{{speed}}\" repeatCount=\"indefinite\"/></textPath></text></g></svg></div>",
    "css": ".bl{position:relative;width:1920px;height:1080px}\n.bl-svg{position:absolute;inset:0;overflow:visible}\n.bl-t{display:none;fill:var(--ink);font:700 34px Roboto,Arial,sans-serif;letter-spacing:.02em;text-transform:uppercase;white-space:pre}\n.bl-r8 .bl-n8{display:inline}\n.bl-r12 .bl-n12{display:inline}\n.bl-r16 .bl-n16{display:inline}\n.bl-r20 .bl-n20{display:inline}\n.bl-dot{font-weight:900}\n.bl-frame{fill:none;stroke:var(--ink);stroke-width:6;stroke-linecap:round}\n.bl-f-dashed .bl-frame{stroke-dasharray:420 120;animation:mceBlDash 12s linear infinite}\n.bl-f-none .bl-frame{display:none}\n@keyframes mceBlDash{to{stroke-dashoffset:-1080}}",
    "animation": {
      "in": [
        {
          "sel": ".bl-frame",
          "from": {
            "opacity": 0,
            "scale": 1.03,
            "transformOrigin": "50% 50%"
          },
          "to": {
            "opacity": 1,
            "scale": 1
          },
          "d": 0.7,
          "e": "power3.out",
          "at": 0
        },
        [
          ".bl-words",
          "fade",
          0.15,
          {
            "d": 0.6
          }
        ]
      ]
    }
  },
  {
    "format": "mce-graphic@1",
    "id": "social-icon-rotator",
    "version": 1,
    "name": "Social Icon Rotator",
    "category": "social",
    "tags": [
      "Social",
      "Icons",
      "Handles",
      "Follow"
    ],
    "addedAt": "2026-11-05",
    "description": "A neat row of social icons. One at a time, each icon opens to show its handle, then closes for the next, round and round",
    "color": "#141414",
    "hold": 0,
    "placement": {
      "x": 120,
      "y": 90,
      "scale": 1
    },
    "fields": [
      {
        "key": "count",
        "label": "How many networks",
        "type": "select",
        "default": "5",
        "options": [
          {
            "value": "3",
            "label": "3"
          },
          {
            "value": "4",
            "label": "4"
          },
          {
            "value": "5",
            "label": "5"
          },
          {
            "value": "6",
            "label": "6"
          }
        ]
      },
      {
        "key": "net1",
        "label": "Network 1",
        "type": "select",
        "options": "brands",
        "default": "instagram"
      },
      {
        "key": "h1",
        "label": "Handle 1",
        "type": "text",
        "default": "@yourchurch"
      },
      {
        "key": "net2",
        "label": "Network 2",
        "type": "select",
        "options": "brands",
        "default": "tiktok"
      },
      {
        "key": "h2",
        "label": "Handle 2",
        "type": "text",
        "default": "@yourchurch"
      },
      {
        "key": "net3",
        "label": "Network 3",
        "type": "select",
        "options": "brands",
        "default": "x"
      },
      {
        "key": "h3",
        "label": "Handle 3",
        "type": "text",
        "default": "@yourchurch"
      },
      {
        "key": "net4",
        "label": "Network 4",
        "type": "select",
        "options": "brands",
        "default": "youtube"
      },
      {
        "key": "h4",
        "label": "Handle 4",
        "type": "text",
        "default": "@yourchurch"
      },
      {
        "key": "net5",
        "label": "Network 5",
        "type": "select",
        "options": "brands",
        "default": "facebook"
      },
      {
        "key": "h5",
        "label": "Handle 5",
        "type": "text",
        "default": "@yourchurch"
      },
      {
        "key": "net6",
        "label": "Network 6",
        "type": "select",
        "options": "brands",
        "default": "whatsapp"
      },
      {
        "key": "h6",
        "label": "Handle 6",
        "type": "text",
        "default": "+000 000 0000"
      },
      {
        "key": "iconColor",
        "label": "Icon colours",
        "type": "select",
        "default": "white",
        "options": [
          {
            "value": "white",
            "label": "Same as the text"
          },
          {
            "value": "brand",
            "label": "Each network's own colour"
          }
        ]
      },
      {
        "key": "tile",
        "label": "Tile colour",
        "type": "color",
        "default": "#141414"
      },
      {
        "key": "ink",
        "label": "Text colour",
        "type": "color",
        "default": "#ffffff"
      }
    ],
    "html": "<div class=\"rt rt-n{{count}} rt-c-{{iconColor}}\"><div class=\"rt-tile\">{{brands:net1}}<span class=\"rt-h\"><span>{{h1}}</span></span></div><div class=\"rt-tile\">{{brands:net2}}<span class=\"rt-h\"><span>{{h2}}</span></span></div><div class=\"rt-tile\">{{brands:net3}}<span class=\"rt-h\"><span>{{h3}}</span></span></div><div class=\"rt-tile\">{{brands:net4}}<span class=\"rt-h\"><span>{{h4}}</span></span></div><div class=\"rt-tile\">{{brands:net5}}<span class=\"rt-h\"><span>{{h5}}</span></span></div><div class=\"rt-tile\">{{brands:net6}}<span class=\"rt-h\"><span>{{h6}}</span></span></div></div>",
    "css": ".rt{display:inline-flex;align-items:center;gap:12px}\n.rt-tile{display:none;align-items:center;height:60px;padding:0 15px;border-radius:10px;background:var(--tile);color:var(--ink)}\n.rt-tile .ic{width:30px;height:30px}\n.rt-c-brand .rt-tile .bi{color:var(--bc)}\n.rt-h{display:block;overflow:hidden;max-width:0;opacity:0;white-space:nowrap;font:700 28px/1 Roboto,Arial,sans-serif;color:var(--ink)}\n.rt-h span{display:block;padding-right:4px}\n.rt-n3 .rt-tile:nth-child(-n+3){display:flex}\n.rt-n3 .rt-tile .rt-h{animation:mceRt3 8.4s ease-in-out infinite}\n.rt-n4 .rt-tile:nth-child(-n+4){display:flex}\n.rt-n4 .rt-tile .rt-h{animation:mceRt4 11.2s ease-in-out infinite}\n.rt-n5 .rt-tile:nth-child(-n+5){display:flex}\n.rt-n5 .rt-tile .rt-h{animation:mceRt5 14s ease-in-out infinite}\n.rt-n6 .rt-tile:nth-child(-n+6){display:flex}\n.rt-n6 .rt-tile .rt-h{animation:mceRt6 16.8s ease-in-out infinite}\n.rt-tile:nth-child(1) .rt-h{animation-delay:1s}\n.rt-tile:nth-child(2) .rt-h{animation-delay:3.8s}\n.rt-tile:nth-child(3) .rt-h{animation-delay:6.6s}\n.rt-tile:nth-child(4) .rt-h{animation-delay:9.4s}\n.rt-tile:nth-child(5) .rt-h{animation-delay:12.2s}\n.rt-tile:nth-child(6) .rt-h{animation-delay:15s}\n@keyframes mceRt3{0%{max-width:0;opacity:0;margin-left:0}5.36%{max-width:360px;opacity:1;margin-left:10px}27.98%{max-width:360px;opacity:1;margin-left:10px}33.33%{max-width:0;opacity:0;margin-left:0}100%{max-width:0;opacity:0;margin-left:0}}\n@keyframes mceRt4{0%{max-width:0;opacity:0;margin-left:0}4.02%{max-width:360px;opacity:1;margin-left:10px}20.98%{max-width:360px;opacity:1;margin-left:10px}25%{max-width:0;opacity:0;margin-left:0}100%{max-width:0;opacity:0;margin-left:0}}\n@keyframes mceRt5{0%{max-width:0;opacity:0;margin-left:0}3.21%{max-width:360px;opacity:1;margin-left:10px}16.79%{max-width:360px;opacity:1;margin-left:10px}20%{max-width:0;opacity:0;margin-left:0}100%{max-width:0;opacity:0;margin-left:0}}\n@keyframes mceRt6{0%{max-width:0;opacity:0;margin-left:0}2.68%{max-width:360px;opacity:1;margin-left:10px}13.99%{max-width:360px;opacity:1;margin-left:10px}16.67%{max-width:0;opacity:0;margin-left:0}100%{max-width:0;opacity:0;margin-left:0}}",
    "animation": {
      "in": [
        [
          ".rt-tile",
          "pop",
          0,
          {
            "d": 0.45,
            "s": 0.08
          }
        ]
      ]
    }
  },
  {
    "format": "mce-graphic@1",
    "version": 1,
    "category": "speaker",
    "tags": [
      "Speaker",
      "Name",
      "Title",
      "Stripe"
    ],
    "addedAt": "2026-11-05",
    "color": "#0b1cf5",
    "hold": 8,
    "placement": {
      "x": 120,
      "y": 100,
      "scale": 1
    },
    "id": "speaker-stripe-white-plate",
    "name": "Speaker · Stripe White Plate",
    "description": "Name types onto a white plate that grows from a thin bar; underneath, a line splits into stripes, fills blue and the title types in",
    "fields": [
      {
        "key": "name",
        "label": "Name (type | for a second line)",
        "type": "text",
        "default": "Speaker Name"
      },
      {
        "key": "title",
        "label": "Title / role",
        "type": "text",
        "default": "Title, role or a short line about the speaker"
      },
      {
        "key": "accent",
        "label": "Box colour",
        "type": "color",
        "default": "#0b1cf5"
      },
      {
        "key": "plate",
        "label": "Name plate colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "nameInk",
        "label": "Name colour",
        "type": "color",
        "default": "#0a0a0a"
      },
      {
        "key": "titleInk",
        "label": "Title colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "stripe",
        "label": "Stripe colour",
        "type": "color",
        "default": "#ffffff"
      }
    ],
    "html": "<div class=\"sa\"><div class=\"sa-name\"><i class=\"sa-plate\"></i><span class=\"sa-t\">{{name|chars}}</span></div>{{#title}}<div class=\"sa-sub\"><i class=\"bx\"><b class=\"bx-fill\"></b><b class=\"bx-s bx-s1\"></b><b class=\"bx-s bx-s2\"></b><b class=\"bx-line\"></b></i><span class=\"sa-st\">{{title|chars}}</span></div>{{/title}}</div>",
    "css": ".sa{display:inline-flex;flex-direction:column;align-items:flex-start}\n.sa-name{position:relative;padding:6px 16px 3px;font:700 66px/1 Roboto,\"MCE Archivo\",Arial,sans-serif;color:var(--nameInk);text-transform:uppercase;letter-spacing:-.01em;white-space:nowrap}\n.sa-plate{position:absolute;inset:0;display:block;background:var(--plate)}\n.sa-t{position:relative}\n.sa-sub{position:relative;margin:10px 0 0 14px;padding:10px 18px;max-width:640px;font:700 19px/1.3 Roboto,\"MCE Archivo\",Arial,sans-serif;color:var(--titleInk);text-transform:uppercase;white-space:normal}\n.sa-st{position:relative}\n.bx{position:absolute;inset:0;display:block}\n.bx b{position:absolute;left:0;right:0;display:block}\n.bx-fill{top:0;bottom:0;background:var(--accent)}\n.bx-s{height:32%;background:var(--stripe)}\n.bx-s1{top:0}\n.bx-s2{bottom:0}\n.bx-line{top:50%;height:3px;margin-top:-1.5px;background:var(--stripe)}",
    "animation": {
      "in": [
        {
          "sel": ".sa-plate",
          "from": {
            "scaleX": 0.012,
            "scaleY": 0,
            "transformOrigin": "0% 50%"
          },
          "to": {
            "scaleY": 1
          },
          "d": 0.24,
          "e": "power2.out",
          "at": 0
        },
        {
          "sel": ".sa-plate",
          "to": {
            "scaleX": 1
          },
          "d": 0.5,
          "e": "power3.inOut",
          "at": 0.24
        },
        {
          "sel": ".sa-t .ch",
          "from": {
            "opacity": 0
          },
          "to": {
            "opacity": 1
          },
          "d": 0.01,
          "s": 0.035,
          "sa": 0.5,
          "e": "none",
          "at": 0.3
        },
        {
          "sel": ".sa-sub .bx-line",
          "from": {
            "scaleX": 0,
            "opacity": 1,
            "transformOrigin": "0% 50%"
          },
          "to": {
            "scaleX": 1
          },
          "d": 0.4,
          "e": "power3.out",
          "at": 0.35
        },
        {
          "sel": ".sa-sub .bx-s",
          "from": {
            "scaleY": 0,
            "transformOrigin": "50% 50%"
          },
          "to": {
            "scaleY": 1
          },
          "d": 0.18,
          "e": "power2.out",
          "s": 0,
          "at": 0.71
        },
        {
          "sel": ".sa-sub .bx-fill",
          "from": {
            "scaleY": 0,
            "transformOrigin": "50% 50%"
          },
          "to": {
            "scaleY": 1
          },
          "d": 0.24,
          "e": "power2.out",
          "at": 0.79
        },
        {
          "sel": ".sa-sub .bx-line",
          "to": {
            "opacity": 0
          },
          "d": 0.01,
          "at": 0.79
        },
        {
          "sel": ".sa-sub .bx-s",
          "to": {
            "scaleY": 0
          },
          "d": 0.2,
          "e": "power2.in",
          "s": 0,
          "at": 0.99
        },
        {
          "sel": ".sa-st .ch",
          "from": {
            "opacity": 0
          },
          "to": {
            "opacity": 1
          },
          "d": 0.01,
          "s": 0.035,
          "sa": 0.7,
          "e": "none",
          "at": 1.05
        }
      ],
      "out": [
        {
          "sel": ".sa-st .ch",
          "to": {
            "opacity": 0
          },
          "d": 0.01,
          "s": 0.03,
          "sa": 0.35,
          "e": "none",
          "fromEnd": true,
          "at": 0
        },
        {
          "sel": ".sa-sub .bx-s",
          "to": {
            "scaleY": 1
          },
          "d": 0.16,
          "e": "power2.out",
          "s": 0,
          "at": 0.25
        },
        {
          "sel": ".sa-sub .bx-fill",
          "to": {
            "scaleY": 0
          },
          "d": 0.2,
          "e": "power2.in",
          "at": 0.37
        },
        {
          "sel": ".sa-sub .bx-line",
          "to": {
            "opacity": 1
          },
          "d": 0.01,
          "at": 0.45
        },
        {
          "sel": ".sa-sub .bx-s",
          "to": {
            "scaleY": 0
          },
          "d": 0.16,
          "e": "power2.in",
          "s": 0,
          "at": 0.47
        },
        {
          "sel": ".sa-sub .bx-line",
          "to": {
            "scaleX": 0,
            "transformOrigin": "100% 50%"
          },
          "d": 0.35,
          "e": "power3.in",
          "at": 0.5900000000000001
        },
        {
          "sel": ".sa-t .ch",
          "to": {
            "opacity": 0
          },
          "d": 0.01,
          "s": 0.03,
          "sa": 0.45,
          "e": "none",
          "fromEnd": true,
          "at": 0.1
        },
        {
          "sel": ".sa-plate",
          "to": {
            "scaleX": 0.012
          },
          "d": 0.45,
          "e": "power3.inOut",
          "at": 0.45
        },
        {
          "sel": ".sa-plate",
          "to": {
            "scaleY": 0
          },
          "d": 0.2,
          "e": "power2.in",
          "at": 0.9
        }
      ]
    }
  },
  {
    "format": "mce-graphic@1",
    "version": 1,
    "category": "speaker",
    "tags": [
      "Speaker",
      "Name",
      "Title",
      "Stripe"
    ],
    "addedAt": "2026-11-05",
    "color": "#0b1cf5",
    "hold": 8,
    "placement": {
      "x": 120,
      "y": 100,
      "scale": 1
    },
    "id": "speaker-stripe-underline-box",
    "name": "Speaker · Stripe Underline Box",
    "description": "White name types in; a line draws under it, splits into stripes, fills blue and the title types into the box",
    "fields": [
      {
        "key": "name",
        "label": "Name (type | for a second line)",
        "type": "text",
        "default": "Speaker Name"
      },
      {
        "key": "title",
        "label": "Title / role",
        "type": "text",
        "default": "Title or role goes here"
      },
      {
        "key": "accent",
        "label": "Box colour",
        "type": "color",
        "default": "#0b1cf5"
      },
      {
        "key": "nameInk",
        "label": "Name colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "titleInk",
        "label": "Title colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "stripe",
        "label": "Stripe colour",
        "type": "color",
        "default": "#ffffff"
      }
    ],
    "html": "<div class=\"sb\"><div class=\"sb-name\">{{name|chars}}</div>{{#title}}<div class=\"sb-sub\"><i class=\"bx\"><b class=\"bx-fill\"></b><b class=\"bx-s bx-s1\"></b><b class=\"bx-s bx-s2\"></b><b class=\"bx-line\"></b></i><span class=\"sb-st\">{{title|chars}}</span></div>{{/title}}</div>",
    "css": ".sb{display:inline-flex;flex-direction:column;align-items:flex-start}\n.sb-name{font:700 66px/.98 Roboto,\"MCE Archivo\",Arial,sans-serif;color:var(--nameInk);text-transform:uppercase;letter-spacing:-.01em;white-space:nowrap;text-shadow:0 2px 10px rgba(0,0,0,.35)}\n.sb-sub{position:relative;margin-top:10px;padding:9px 16px;max-width:640px;font:700 21px/1.3 Roboto,\"MCE Archivo\",Arial,sans-serif;color:var(--titleInk);text-transform:uppercase;white-space:normal}\n.sb-st{position:relative}\n.bx{position:absolute;inset:0;display:block}\n.bx b{position:absolute;left:0;right:0;display:block}\n.bx-fill{top:0;bottom:0;background:var(--accent)}\n.bx-s{height:32%;background:var(--stripe)}\n.bx-s1{top:0}\n.bx-s2{bottom:0}\n.bx-line{top:50%;height:3px;margin-top:-1.5px;background:var(--stripe)}",
    "animation": {
      "in": [
        {
          "sel": ".sb-name .ch",
          "from": {
            "opacity": 0
          },
          "to": {
            "opacity": 1
          },
          "d": 0.01,
          "s": 0.035,
          "sa": 0.55,
          "e": "none",
          "at": 0
        },
        {
          "sel": ".sb-sub .bx-line",
          "from": {
            "scaleX": 0,
            "opacity": 1,
            "transformOrigin": "0% 50%"
          },
          "to": {
            "scaleX": 1
          },
          "d": 0.4,
          "e": "power3.out",
          "at": 0.3
        },
        {
          "sel": ".sb-sub .bx-s",
          "from": {
            "scaleY": 0,
            "transformOrigin": "50% 50%"
          },
          "to": {
            "scaleY": 1
          },
          "d": 0.18,
          "e": "power2.out",
          "s": 0,
          "at": 0.6599999999999999
        },
        {
          "sel": ".sb-sub .bx-fill",
          "from": {
            "scaleY": 0,
            "transformOrigin": "50% 50%"
          },
          "to": {
            "scaleY": 1
          },
          "d": 0.24,
          "e": "power2.out",
          "at": 0.74
        },
        {
          "sel": ".sb-sub .bx-line",
          "to": {
            "opacity": 0
          },
          "d": 0.01,
          "at": 0.74
        },
        {
          "sel": ".sb-sub .bx-s",
          "to": {
            "scaleY": 0
          },
          "d": 0.2,
          "e": "power2.in",
          "s": 0,
          "at": 0.94
        },
        {
          "sel": ".sb-st .ch",
          "from": {
            "opacity": 0
          },
          "to": {
            "opacity": 1
          },
          "d": 0.01,
          "s": 0.035,
          "sa": 0.7,
          "e": "none",
          "at": 1
        }
      ],
      "out": [
        {
          "sel": ".sb-st .ch",
          "to": {
            "opacity": 0
          },
          "d": 0.01,
          "s": 0.03,
          "sa": 0.35,
          "e": "none",
          "fromEnd": true,
          "at": 0
        },
        {
          "sel": ".sb-sub .bx-s",
          "to": {
            "scaleY": 1
          },
          "d": 0.16,
          "e": "power2.out",
          "s": 0,
          "at": 0.25
        },
        {
          "sel": ".sb-sub .bx-fill",
          "to": {
            "scaleY": 0
          },
          "d": 0.2,
          "e": "power2.in",
          "at": 0.37
        },
        {
          "sel": ".sb-sub .bx-line",
          "to": {
            "opacity": 1
          },
          "d": 0.01,
          "at": 0.45
        },
        {
          "sel": ".sb-sub .bx-s",
          "to": {
            "scaleY": 0
          },
          "d": 0.16,
          "e": "power2.in",
          "s": 0,
          "at": 0.47
        },
        {
          "sel": ".sb-sub .bx-line",
          "to": {
            "scaleX": 0,
            "transformOrigin": "100% 50%"
          },
          "d": 0.35,
          "e": "power3.in",
          "at": 0.5900000000000001
        },
        {
          "sel": ".sb-name .ch",
          "to": {
            "opacity": 0
          },
          "d": 0.01,
          "s": 0.03,
          "sa": 0.5,
          "e": "none",
          "fromEnd": true,
          "at": 0.35
        }
      ]
    }
  },
  {
    "format": "mce-graphic@1",
    "version": 1,
    "category": "speaker",
    "tags": [
      "Speaker",
      "Name",
      "Title",
      "Stripe"
    ],
    "addedAt": "2026-11-05",
    "color": "#0b1cf5",
    "hold": 8,
    "placement": {
      "x": 120,
      "y": 100,
      "scale": 1
    },
    "id": "speaker-stripe-blue-plate",
    "name": "Speaker · Stripe Blue Plate",
    "description": "A thin bar widens into a plate with a white edge running ahead of the blue; the name types onto it and the title types in below",
    "fields": [
      {
        "key": "name",
        "label": "Name (type | for a second line)",
        "type": "text",
        "default": "Speaker Name"
      },
      {
        "key": "title",
        "label": "Title / role",
        "type": "text",
        "default": "Title or role goes here"
      },
      {
        "key": "size",
        "label": "Title size",
        "type": "select",
        "default": "m",
        "options": [
          {
            "value": "s",
            "label": "Small (two lines)"
          },
          {
            "value": "m",
            "label": "Medium"
          }
        ]
      },
      {
        "key": "accent",
        "label": "Box colour",
        "type": "color",
        "default": "#0b1cf5"
      },
      {
        "key": "nameInk",
        "label": "Name colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "titleInk",
        "label": "Title colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "stripe",
        "label": "Stripe colour",
        "type": "color",
        "default": "#ffffff"
      }
    ],
    "html": "<div class=\"sc sc-z-{{size}}\"><div class=\"sc-name\"><i class=\"sc-edge\"></i><i class=\"sc-fill\"></i><span class=\"sc-t\">{{name|chars}}</span></div>{{#title}}<div class=\"sc-sub\">{{title|chars}}</div>{{/title}}</div>",
    "css": ".sc{display:inline-flex;flex-direction:column;align-items:flex-start}\n.sc-name{position:relative;padding:6px 14px 3px;font:700 66px/1 Roboto,\"MCE Archivo\",Arial,sans-serif;color:var(--nameInk);text-transform:uppercase;letter-spacing:-.01em;white-space:nowrap}\n.sc-edge,.sc-fill{position:absolute;inset:0;display:block}\n.sc-edge{background:var(--stripe)}\n.sc-fill{background:var(--accent)}\n.sc-t{position:relative}\n.sc-sub{margin-top:10px;max-width:640px;font:700 24px/1.3 Roboto,\"MCE Archivo\",Arial,sans-serif;color:var(--titleInk);text-transform:uppercase;white-space:normal;text-shadow:0 2px 8px rgba(0,0,0,.4)}\n.sc-z-s .sc-sub{font-size:15px;max-width:520px}",
    "animation": {
      "in": [
        {
          "sel": ".sc-edge",
          "from": {
            "scaleX": 0.012,
            "scaleY": 0,
            "transformOrigin": "0% 50%"
          },
          "to": {
            "scaleY": 1
          },
          "d": 0.24,
          "e": "power2.out",
          "at": 0
        },
        {
          "sel": ".sc-edge",
          "to": {
            "scaleX": 1
          },
          "d": 0.5,
          "e": "power3.inOut",
          "at": 0.24
        },
        {
          "sel": ".sc-fill",
          "from": {
            "scaleX": 0,
            "transformOrigin": "0% 50%"
          },
          "to": {
            "scaleX": 1
          },
          "d": 0.55,
          "e": "power3.inOut",
          "at": 0.32
        },
        {
          "sel": ".sc-t .ch",
          "from": {
            "opacity": 0
          },
          "to": {
            "opacity": 1
          },
          "d": 0.01,
          "s": 0.035,
          "sa": 0.5,
          "e": "none",
          "at": 0.32
        },
        {
          "sel": ".sc-sub .ch",
          "from": {
            "opacity": 0
          },
          "to": {
            "opacity": 1
          },
          "d": 0.01,
          "s": 0.035,
          "sa": 0.8,
          "e": "none",
          "at": 0.45
        }
      ],
      "out": [
        {
          "sel": ".sc-sub .ch",
          "to": {
            "opacity": 0
          },
          "d": 0.01,
          "s": 0.03,
          "sa": 0.35,
          "e": "none",
          "fromEnd": true,
          "at": 0
        },
        {
          "sel": ".sc-t .ch",
          "to": {
            "opacity": 0
          },
          "d": 0.01,
          "s": 0.03,
          "sa": 0.45,
          "e": "none",
          "fromEnd": true,
          "at": 0.05
        },
        {
          "sel": ".sc-fill",
          "to": {
            "scaleX": 0
          },
          "d": 0.45,
          "e": "power3.inOut",
          "at": 0.12
        },
        {
          "sel": ".sc-edge",
          "to": {
            "scaleX": 0.012
          },
          "d": 0.45,
          "e": "power3.inOut",
          "at": 0.28
        },
        {
          "sel": ".sc-edge",
          "to": {
            "scaleY": 0
          },
          "d": 0.2,
          "e": "power2.in",
          "at": 0.73
        }
      ]
    }
  },
  {
    "format": "mce-graphic@1",
    "version": 1,
    "category": "speaker",
    "tags": [
      "Speaker",
      "Name",
      "Title",
      "Stripe"
    ],
    "addedAt": "2026-11-05",
    "color": "#0b1cf5",
    "hold": 8,
    "placement": {
      "x": 120,
      "y": 100,
      "scale": 1
    },
    "id": "speaker-stripe-side-tag",
    "name": "Speaker · Stripe Side Tag",
    "description": "Name types in, then a line draws out to its left, splits into stripes and becomes a small blue tag with the role",
    "fields": [
      {
        "key": "name",
        "label": "Name (type | for a second line)",
        "type": "text",
        "default": "Speaker Name"
      },
      {
        "key": "title",
        "label": "Title / role",
        "type": "text",
        "default": "Role"
      },
      {
        "key": "accent",
        "label": "Box colour",
        "type": "color",
        "default": "#0b1cf5"
      },
      {
        "key": "nameInk",
        "label": "Name colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "titleInk",
        "label": "Tag text colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "stripe",
        "label": "Stripe colour",
        "type": "color",
        "default": "#ffffff"
      }
    ],
    "html": "<div class=\"sd\">{{#title}}<div class=\"sd-tag\"><i class=\"bx\"><b class=\"bx-fill\"></b><b class=\"bx-s bx-s1\"></b><b class=\"bx-s bx-s2\"></b><b class=\"bx-line\"></b></i><span class=\"sd-st\">{{title|chars}}</span></div>{{/title}}<div class=\"sd-name\">{{name|chars}}</div></div>",
    "css": ".sd{display:inline-flex;align-items:center;gap:10px}\n.sd-tag{position:relative;padding:8px 14px;font:700 20px/1 Roboto,\"MCE Archivo\",Arial,sans-serif;color:var(--titleInk);text-transform:uppercase;white-space:nowrap}\n.sd-st{position:relative}\n.sd-name{font:700 60px/1 Roboto,\"MCE Archivo\",Arial,sans-serif;color:var(--nameInk);text-transform:uppercase;letter-spacing:-.01em;white-space:nowrap;text-shadow:0 2px 10px rgba(0,0,0,.35)}\n.bx{position:absolute;inset:0;display:block}\n.bx b{position:absolute;left:0;right:0;display:block}\n.bx-fill{top:0;bottom:0;background:var(--accent)}\n.bx-s{height:32%;background:var(--stripe)}\n.bx-s1{top:0}\n.bx-s2{bottom:0}\n.bx-line{top:50%;height:3px;margin-top:-1.5px;background:var(--stripe)}",
    "animation": {
      "in": [
        {
          "sel": ".sd-name .ch",
          "from": {
            "opacity": 0
          },
          "to": {
            "opacity": 1
          },
          "d": 0.01,
          "s": 0.035,
          "sa": 0.5,
          "e": "none",
          "at": 0
        },
        {
          "sel": ".sd-tag .bx-line",
          "from": {
            "scaleX": 0,
            "opacity": 1,
            "transformOrigin": "100% 50%"
          },
          "to": {
            "scaleX": 1
          },
          "d": 0.4,
          "e": "power3.out",
          "at": 0.45
        },
        {
          "sel": ".sd-tag .bx-s",
          "from": {
            "scaleY": 0,
            "transformOrigin": "50% 50%"
          },
          "to": {
            "scaleY": 1
          },
          "d": 0.18,
          "e": "power2.out",
          "s": 0,
          "at": 0.81
        },
        {
          "sel": ".sd-tag .bx-fill",
          "from": {
            "scaleY": 0,
            "transformOrigin": "50% 50%"
          },
          "to": {
            "scaleY": 1
          },
          "d": 0.24,
          "e": "power2.out",
          "at": 0.89
        },
        {
          "sel": ".sd-tag .bx-line",
          "to": {
            "opacity": 0
          },
          "d": 0.01,
          "at": 0.89
        },
        {
          "sel": ".sd-tag .bx-s",
          "to": {
            "scaleY": 0
          },
          "d": 0.2,
          "e": "power2.in",
          "s": 0,
          "at": 1.09
        },
        {
          "sel": ".sd-st .ch",
          "from": {
            "opacity": 0
          },
          "to": {
            "opacity": 1
          },
          "d": 0.01,
          "s": 0.035,
          "sa": 0.45,
          "e": "none",
          "at": 1.15
        }
      ],
      "out": [
        {
          "sel": ".sd-st .ch",
          "to": {
            "opacity": 0
          },
          "d": 0.01,
          "s": 0.03,
          "sa": 0.3,
          "e": "none",
          "fromEnd": true,
          "at": 0
        },
        {
          "sel": ".sd-tag .bx-s",
          "to": {
            "scaleY": 1
          },
          "d": 0.16,
          "e": "power2.out",
          "s": 0,
          "at": 0.2
        },
        {
          "sel": ".sd-tag .bx-fill",
          "to": {
            "scaleY": 0
          },
          "d": 0.2,
          "e": "power2.in",
          "at": 0.32
        },
        {
          "sel": ".sd-tag .bx-line",
          "to": {
            "opacity": 1
          },
          "d": 0.01,
          "at": 0.4
        },
        {
          "sel": ".sd-tag .bx-s",
          "to": {
            "scaleY": 0
          },
          "d": 0.16,
          "e": "power2.in",
          "s": 0,
          "at": 0.42000000000000004
        },
        {
          "sel": ".sd-tag .bx-line",
          "to": {
            "scaleX": 0,
            "transformOrigin": "0% 50%"
          },
          "d": 0.35,
          "e": "power3.in",
          "at": 0.54
        },
        {
          "sel": ".sd-name .ch",
          "to": {
            "opacity": 0
          },
          "d": 0.01,
          "s": 0.03,
          "sa": 0.4,
          "e": "none",
          "fromEnd": true,
          "at": 0.75
        }
      ]
    }
  },
  {
    "format": "mce-graphic@1",
    "version": 1,
    "category": "speaker",
    "tags": [
      "Speaker",
      "Name",
      "Title",
      "Stripe"
    ],
    "addedAt": "2026-11-05",
    "color": "#0b1cf5",
    "hold": 8,
    "placement": {
      "x": 120,
      "y": 100,
      "scale": 1
    },
    "id": "speaker-stripe-split-name",
    "name": "Speaker · Stripe Split Name",
    "description": "A line splits into stripes and fills into a blue box for the first name; the last name and the title type in underneath",
    "fields": [
      {
        "key": "first",
        "label": "First name",
        "type": "text",
        "default": "Speaker"
      },
      {
        "key": "last",
        "label": "Last name",
        "type": "text",
        "default": "Name"
      },
      {
        "key": "title",
        "label": "Title / role",
        "type": "text",
        "default": "Title, role or a short line about the speaker"
      },
      {
        "key": "accent",
        "label": "Box colour",
        "type": "color",
        "default": "#0b1cf5"
      },
      {
        "key": "nameInk",
        "label": "Name colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "titleInk",
        "label": "Title colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "stripe",
        "label": "Stripe colour",
        "type": "color",
        "default": "#ffffff"
      }
    ],
    "html": "<div class=\"se\"><div class=\"se-first\"><i class=\"bx\"><b class=\"bx-fill\"></b><b class=\"bx-s bx-s1\"></b><b class=\"bx-s bx-s2\"></b><b class=\"bx-line\"></b></i><span class=\"se-ft\">{{first|chars}}</span></div><div class=\"se-last\">{{last|chars}}</div>{{#title}}<div class=\"se-sub\">{{title|chars}}</div>{{/title}}</div>",
    "css": ".se{display:inline-flex;flex-direction:column;align-items:flex-start}\n.se-first{position:relative;padding:5px 12px 2px;font:700 60px/1 Roboto,\"MCE Archivo\",Arial,sans-serif;color:var(--nameInk);text-transform:uppercase;letter-spacing:-.01em;white-space:nowrap}\n.se-ft{position:relative}\n.se-last{padding:2px 12px 0;font:700 60px/1 Roboto,\"MCE Archivo\",Arial,sans-serif;color:var(--nameInk);text-transform:uppercase;letter-spacing:-.01em;white-space:nowrap;text-shadow:0 2px 10px rgba(0,0,0,.35)}\n.se-sub{margin:14px 0 0 12px;max-width:560px;font:700 16px/1.3 Roboto,\"MCE Archivo\",Arial,sans-serif;color:var(--titleInk);text-transform:uppercase;white-space:normal;text-shadow:0 2px 8px rgba(0,0,0,.4)}\n.bx{position:absolute;inset:0;display:block}\n.bx b{position:absolute;left:0;right:0;display:block}\n.bx-fill{top:0;bottom:0;background:var(--accent)}\n.bx-s{height:32%;background:var(--stripe)}\n.bx-s1{top:0}\n.bx-s2{bottom:0}\n.bx-line{top:50%;height:3px;margin-top:-1.5px;background:var(--stripe)}",
    "animation": {
      "in": [
        {
          "sel": ".se-first .bx-line",
          "from": {
            "scaleX": 0,
            "opacity": 1,
            "transformOrigin": "0% 50%"
          },
          "to": {
            "scaleX": 1
          },
          "d": 0.4,
          "e": "power3.out",
          "at": 0
        },
        {
          "sel": ".se-first .bx-s",
          "from": {
            "scaleY": 0,
            "transformOrigin": "50% 50%"
          },
          "to": {
            "scaleY": 1
          },
          "d": 0.18,
          "e": "power2.out",
          "s": 0,
          "at": 0.36
        },
        {
          "sel": ".se-first .bx-fill",
          "from": {
            "scaleY": 0,
            "transformOrigin": "50% 50%"
          },
          "to": {
            "scaleY": 1
          },
          "d": 0.24,
          "e": "power2.out",
          "at": 0.44
        },
        {
          "sel": ".se-first .bx-line",
          "to": {
            "opacity": 0
          },
          "d": 0.01,
          "at": 0.44
        },
        {
          "sel": ".se-first .bx-s",
          "to": {
            "scaleY": 0
          },
          "d": 0.2,
          "e": "power2.in",
          "s": 0,
          "at": 0.64
        },
        {
          "sel": ".se-ft .ch",
          "from": {
            "opacity": 0
          },
          "to": {
            "opacity": 1
          },
          "d": 0.01,
          "s": 0.035,
          "sa": 0.4,
          "e": "none",
          "at": 0.7
        },
        {
          "sel": ".se-last .ch",
          "from": {
            "opacity": 0
          },
          "to": {
            "opacity": 1
          },
          "d": 0.01,
          "s": 0.035,
          "sa": 0.45,
          "e": "none",
          "at": 0.8
        },
        {
          "sel": ".se-sub .ch",
          "from": {
            "opacity": 0
          },
          "to": {
            "opacity": 1
          },
          "d": 0.01,
          "s": 0.035,
          "sa": 0.7,
          "e": "none",
          "at": 0.95
        }
      ],
      "out": [
        {
          "sel": ".se-sub .ch",
          "to": {
            "opacity": 0
          },
          "d": 0.01,
          "s": 0.03,
          "sa": 0.3,
          "e": "none",
          "fromEnd": true,
          "at": 0
        },
        {
          "sel": ".se-last .ch",
          "to": {
            "opacity": 0
          },
          "d": 0.01,
          "s": 0.03,
          "sa": 0.35,
          "e": "none",
          "fromEnd": true,
          "at": 0.1
        },
        {
          "sel": ".se-ft .ch",
          "to": {
            "opacity": 0
          },
          "d": 0.01,
          "s": 0.03,
          "sa": 0.3,
          "e": "none",
          "fromEnd": true,
          "at": 0.2
        },
        {
          "sel": ".se-first .bx-s",
          "to": {
            "scaleY": 1
          },
          "d": 0.16,
          "e": "power2.out",
          "s": 0,
          "at": 0.5
        },
        {
          "sel": ".se-first .bx-fill",
          "to": {
            "scaleY": 0
          },
          "d": 0.2,
          "e": "power2.in",
          "at": 0.62
        },
        {
          "sel": ".se-first .bx-line",
          "to": {
            "opacity": 1
          },
          "d": 0.01,
          "at": 0.7
        },
        {
          "sel": ".se-first .bx-s",
          "to": {
            "scaleY": 0
          },
          "d": 0.16,
          "e": "power2.in",
          "s": 0,
          "at": 0.72
        },
        {
          "sel": ".se-first .bx-line",
          "to": {
            "scaleX": 0,
            "transformOrigin": "100% 50%"
          },
          "d": 0.35,
          "e": "power3.in",
          "at": 0.8400000000000001
        }
      ]
    }
  },
  {
    "format": "mce-graphic@1",
    "id": "numbered-point-bar",
    "version": 1,
    "name": "Numbered Point Bar",
    "category": "service",
    "tags": [
      "Sermon",
      "Point",
      "Number",
      "Outline",
      "Key point"
    ],
    "addedAt": "2026-12-03",
    "description": "A dark red bar with a round numbered badge for a sermon point or a list item. The bar sweeps in, the number pops, then the point rises in capitals",
    "color": "#7a0f14",
    "hold": 0,
    "placement": {
      "x": 110,
      "y": 60,
      "scale": 1
    },
    "fields": [
      {
        "key": "num",
        "label": "Number (leave empty for no badge)",
        "type": "text",
        "default": "1"
      },
      {
        "key": "text",
        "label": "Point (wraps on its own; press Enter for a new line)",
        "type": "text",
        "default": "Your sermon point goes here",
        "multiline": true
      },
      {
        "key": "size",
        "label": "Text size",
        "type": "select",
        "default": "m",
        "options": [
          {
            "value": "s",
            "label": "Small"
          },
          {
            "value": "m",
            "label": "Medium"
          },
          {
            "value": "l",
            "label": "Large"
          }
        ]
      },
      {
        "key": "bar",
        "label": "Bar colour",
        "type": "color",
        "default": "#7a0f14",
        "shades": true
      },
      {
        "key": "t",
        "label": "Text colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "badge",
        "label": "Badge colour",
        "type": "color",
        "default": "#a3141b"
      },
      {
        "key": "nt",
        "label": "Number colour",
        "type": "color",
        "default": "#ffffff"
      }
    ],
    "animation": {
      "in": [
        [
          ".np-bar",
          "wipeL",
          0,
          {
            "d": 0.7
          }
        ],
        [
          ".np-badge",
          "pop",
          0.4,
          {
            "d": 0.5
          }
        ],
        [
          ".np-text",
          "up",
          0.5,
          {
            "d": 0.6
          }
        ]
      ],
      "out": [
        {
          "sel": ".np-text",
          "to": {
            "y": -16,
            "opacity": 0
          },
          "at": 0,
          "d": 0.3,
          "e": "power2.in"
        },
        {
          "sel": ".np-badge",
          "to": {
            "scale": 0,
            "opacity": 0
          },
          "at": 0,
          "d": 0.3,
          "e": "power2.in"
        },
        {
          "sel": ".np-bar",
          "to": {
            "clipPath": "inset(0% 0% 0% 100%)"
          },
          "at": 0.2,
          "d": 0.55,
          "e": "power3.inOut"
        }
      ]
    },
    "css": ".np{position:relative;width:1700px}\n.np-bar{position:relative;display:flex;align-items:center;min-height:170px;padding:26px 64px;border-radius:10px;overflow:hidden;background:linear-gradient(180deg,var(--bar) 0%,var(--bar) 70%,var(--bar-d) 150%);box-shadow:0 12px 30px rgba(0,0,0,.35)}\n.np-badge{position:absolute;left:44px;top:calc(50% - 68px);width:136px;height:136px;border-radius:50%;box-sizing:border-box;display:flex;align-items:center;justify-content:center;border:7px solid rgba(255,255,255,.55);background:radial-gradient(circle at 35% 28%,rgba(255,255,255,.38),rgba(255,255,255,0) 52%),var(--badge);box-shadow:0 6px 16px rgba(0,0,0,.35)}\n.np-num{font:600 84px/1 Montserrat,Arial,sans-serif;color:var(--nt)}\n.np-badge+.np-text{margin-left:164px}\n.np-text{position:relative;width:100%;font:800 50px/1.16 Montserrat,Arial,sans-serif;color:var(--t);text-transform:uppercase;white-space:normal;text-shadow:0 2px 4px rgba(0,0,0,.3)}\n.np-sz-s .np-text{font-size:42px}\n.np-sz-l .np-text{font-size:58px}",
    "html": "<div class=\"np np-sz-{{size}}\">\n  <div class=\"np-bar\">{{#num}}<div class=\"np-badge\"><span class=\"np-num\">{{num}}</span></div>{{/num}}<div class=\"np-text\">{{text|br}}</div></div>\n</div>"
  },
  {
    "format": "mce-graphic@1",
    "id": "royal-purple-now-ministering",
    "version": 1,
    "name": "Royal Purple Now Ministering",
    "category": "service",
    "description": "Who is ministering: a textured purple bar with the title and name, a yellow label tab, the minister's cut-out photo standing on the left and your logo on the right. The bar sweeps in, the tab rises and the photo and name follow",
    "color": "#4d0b80",
    "hold": 0,
    "addedAt": "2026-12-30",
    "tags": [
      "speaker",
      "pastor",
      "preacher",
      "minister",
      "photo"
    ],
    "placement": {
      "x": 28,
      "y": 40,
      "scale": 1
    },
    "fields": [
      {
        "key": "label",
        "label": "Small label",
        "type": "text",
        "default": "NOW MINISTERING"
      },
      {
        "key": "role",
        "label": "Title before the name",
        "type": "text",
        "default": "PASTOR"
      },
      {
        "key": "name",
        "label": "Name",
        "type": "text",
        "default": "YOUR NAME"
      },
      {
        "key": "photo",
        "label": "Photo (a cut-out with a see-through background looks best)",
        "type": "image",
        "default": "data:image/webp;base64,UklGRgQPAABXRUJQVlA4WAoAAAAQAAAAwQEAawEAQUxQSM8IAAABCnv8/ylv2zwyxxAG1VAGQ181lFkpuMzM3KocxkGZQWNlWK6ckdKB7aI6DC0vTuQwR5kDCoNj/f5t47vf89Xwd3cRMQHyf///b6wlZz768qSW9mkdG8m4DmlvmWQfPbMkaxK8eFws2U1fqSRj4y4KZjvyh77eQV97hw1J1qLfnZO30UFqW+7ol4UINP+qiw7q/b+8IJBd6D9+OfXAZWP7Zw9CH+ylHurePzsr0H9kknp0criD3+WLqMfLxdg7/i9Gia31uBv0s25SpPx0MOZ6jd9OCrXjCgF34lJS7Pw6tAVG7yfl7g4L1Ia0GyW7IUBrThlF22aU5b+WIWXLq/kQK5xMSreFAOuTIMVLH3hVziflz3fgqltDGrQCrXPTpMW0ACu0hzTpzoPVyduNNu0poDpyE2l001GQKl9GWl1aDqgB80mz8xycyqaTdqcVgSnvC6PhKQ5LEaNlgdIVRtNXAemwrbqSw2GUP9Noe7qgKEoaj4DobqP1OyFUs0tvu2oBlDuLND8jFz/DSPvD4FOxQ3/bq9ATNwx04LnasNBBp3QtD1aXISdCTBTgNB7ggjsJN3HDRgebesPHTBNq4owwDjT1hpOZJszEWWEcZOoNLzNNiIkzwzjA1BtuZprw8hY7jIXLgF382DkILcOIocPQMpsjFiwNhqWClShPIlAp3sWTf5Yg5W5iqiBlKlcSQOmd4Yr0wcnNxNabcRLji8CkYBtf0gUouZgYG0JJhDMvoSTJmSRIqom11RgZxxvBSBtvLEZSvLEQCRrmCkKu5o5DyEvcsQhp445FSIo7FiCHG/YG8XEzfxw+nuKPw8db/LH4SPBH8LGSPw4eeV38sQ4dhxsGW3SEOBRCx90cEnQ8xSGHjrc4FEVHnEMOHW0csuiYyqEEOmZzyKEjyaEkOlZyyKEjxSGLjr0cSqODOOzQ4bJAaQ6l0WE5ZNGR5FASHbM5ZNExlUMOHW0csuiIc8ihI8YhQUeUQw4dT3HIoeNuDgk6QhwKoeNwDll05HXx50AuOmQlf5zAM8Efwcdb/LH4eIo/Dh9X88fhI8gfwYekuGMFoHHuOISM444g5GLuCEIGd/NGBiJEkrxJCkRjvBGMhHnjMFKZ4YyUY0Rmc8YKSF/ijEXJaZyxKAmk+bJOUCIxvrzlwfRmvtyMkz4ZruzrgxOZypWEB9S7uSJIKenkyaZipEiEJ+JBtYEnghVxHHEC1rs5Imgp2cmPTcVokSg/Ih5cj+nihj0aLxLjxlseYJsyvOg6GjES50XMg2xThhPSiBlxnHAC2qYMH6QRNeL44AS2TRkuSCNuJMIF8YBbtpoHa0qRI1fzwAl24xxwAt6q7frbUYkeGae/YR58C5O6m5mLH6ndpbddNYLgu/UmHobf0pkVEBcv0NdMQZHUbtWVHObh+CpdXeEhOaIn8aCcP11HX+RjScqm62e6FTQPmK+b+U7wXL5ML8vKBdFHbtLJOvEwffJ2fdg6D9WhPbpwIcH1uWk9pMVDdt0aHVjxsF05X33znaC7T0J10sfDd+FktdlCQXjgTZU58UDevFpVa8/3cN7vt2r6qK9A/ZE96nGPeWivm6maWTUe3vMe36wS+2SeQL7/d7tUYb/XX2Bf3aqG1mqB/sWLep5c7KE/7/HNPcs+mSdZwMAVn/QcuTLgZQuPi+7qCdu/K15Wse+TSw42N6xMso6BEyd8uf9g2ffZmPqAl6UsveIHS78++cGVxV6WM3jRuFiy+6uRZGzcxUEvW1py5qMvT2ppn9axkYzrkPaWSTZ8Won3f///78E5NTe/1JYijW9offGm43Jg0+uUh6J/Ix7unBq1p/RCS80T7y8kdjorNSjpf+NPVhFb5Sc39EeHu+KV6cTev7vL+6PC3RxdQGy27ub+cBgc/rSLmG0/eWgwECof/5KYnghXQsAO+2uGGC9/fdL6vIHhBPnAL9xA35bb3LKPfOLe2AW5fuyw59aSr1zz7GF+a+hHGfKdMiXkowrvmEU+VW7P90elEzrJx663pf7Hju0kn9s5ptTfWGfIB3eOKfUvvUYb8smd1vmTgkfXk49e90iB/8i7byX5bHdPns+4eBH5cLnYTxzZSj69VfxC8Qt7ybe754t9QfNK4+tXXMK/Pm+T73+rL/Oa1xMA113CudIPCYTvWbaduJRgKJZngVH7CYj7R3BsQDuB8bcD2HXcSgPHFdXMunwbAdJexapvZQiSMpFRHxhYvs+l4oQB5uclLBo0g6A5bTCDjlpK4FxSxZ7qToLnmmrmnLCRAJpqYM1pWw1Et5zBmPN3GpDuuJAt5xNQhSknb0eKFZbUbSKobhKGHLmOwOqEHYcuI7guK2dG/j8IsE54ETWQdawIG9A6RpyzHzX7m9gQTBFs1woTcj4n4H6aw4OnCLqOBUO7sSPnM2BIyoB3Q1B/HxN827V3twGwaK58M4Jshd7+aCD8e63dbUAsGhu4BUVukL7eIhhHtXWywfGBU3U1HUhmqqbuNlAWLfXdhKVUXx09RWB2GhqSRlM6qJ8IwVm04/bgyQV1EzWAdpop70KUrdDLSwbSViv9tmDKWZ2MM6AWjfRah6q1efp4wMD6Ln3MxpXVRoMBtugiiiynieJdyNpZoocwQftuPczB1t+1UE3grtbBU+hyGggsQ1dSA6cRvBvUF8HXS8oLbMTXElHdaQbgVnUvIewp1c1G2FTFlWcQJpVqCxuIO7XFMeaUVrQTY2JVFiKQh1T2FMqcyhIoa1NY0R6UbcpRV4hg3qCup3A2TF1TcPZbdaVwZpUVNEAXVV2MNFGVQ9o4VbUhLa6qFNKsog4xUBc1hbAWUlMYa05NEayJmtqwZtW0EmtOSSXdWDtQqqIGA3ZR0dVocyoahrZhKoqgTVQUR1tMRbPRllBRCm0rFZTXhTbr1BM0cBf1NOCtWj0X4y2knpvxdrN6wnhz6hmHN1FPBG8vqSeGt7fUE8ebU08b3qx6puLNqWc23qx6knhLqieFN6ueNN7S6tmLN9dTAABWUDggDgYAAJBKAJ0BKsIBbAE+YTCTR7+joaEkO8gb8AwJaW7kqB5rxmzC38AwADA/2gD8AP0A/umqAfgB+gH9V0M+j/yQD8ALu5oYk51jbpc7v50u+x7z//l8my6O/gB+gH4t9/qJ4Lu/vDmsCM1XoSND8M+EAqou2SOawLXBiociHD3pQVhCcvgPDbWfAtcIBVRdskcyv6lN+MV2mNI3JctWyRzWBa4QBRsvDq2duzS/ITKvouyRzWBa4QBGIkNc1wlgh31UoMIINn4y6lpI5rAtcIBRe1b9coIkNWGRhVRdskc1fQqOrZ3OMeocb3jKsC1wgFVF2lnl1YfjUcVodpmIBn/t9NPbH/agfvj2SOawLXCAUXhp/XKCJCmFF2yRzWBa4MJiFTj02pQzyqR0+YVgWuEAqou0tBzokCOmTcafIUA3gYYDoCe/xhIBa4QCqi7ZGiYhiy9UO3djDp5IP0aCXGTmHGrcc20gKqLtkjmsCygmfE1GLT48DoEmE69B6k0Y+SWuEAqou2SOap7uiQYsr7DNBuGCmEtcIBVRdskcRF8gIXwa6VmT5+FUh+1/mwYCO+qOaMKqLtkYRhhKAGlnCsB19Mqf9dA9iItzdg4QCqfxnY6caT77q2dzi+LoPKVpI4rREkV1ygiT77q2dzjSf/FvbBVP0EAV8/vurZ3ONJ991bOoGSvl6NeiSD1oiSljnc40n33Vs7nGk+5EOKD2qrAhdN/pPvvqpQRJ991bO5xj77i4W0+DAhqsL8nY+L76qUESffdWzuQ/xSF0bbc/f6qUESffdWzucaT7626OYxIQAP7PZAY/qv//7+809zQvQAB/8yJpjBDf4NisP6M1mfh/Qa8HoMkIWGRo5gcAB98rbUPyhYwMrAYDXfTwOtuiGAniG2IEAYxm6vF2QAE5tIeOpSsjNKGpQdjTEAktFqooLmLFPTsQAri/8GIvqxyxHiwe0wbfYrMpI8AAoiPW/qJgapHniEOwkdfS2fEIghjpWyAxlyagAtF08y+t+AgreULlI/V+tf1s7vfBYrdR8GrSBb7vMUAJ6TwYQI7DUhBwAFFML4A7WonzlNwAOx6pLcbDYBeRbzAb8jrhobHlw7dTr8J2h24AD49jmHciLro4OfdboX2sgXEyNWzpq7kJ2OuvtgTXM/3Er/MKVewFtGfnVKUdABYq/XJl3DRFACnT8JeoFipD8Gnjkf72LNE7bA8fBlLyTQQjscAACX977I3Rk5kRu1cWe5xdlq/qXTXx5MGFAqIWqvNZAifAABKK5RmD27cH3QjDzUOJq69QcmNqmFR0th4d/k1zlyp+vM0grP0gYDa+zmG2Oz/kBpFPrjw51iL6groW/FlHinPHyLRFtNxhnGARqBGg2VhB3XaCRmXShIwScdOXG9C+UO6gAAAPw3HLCHE1EHa+nLMJPjn1yUe21ml/3LEdkAAX/wEixif0L+jNjBns8Jr4yUBGnUzVUJn8x7hJP04rR75iMt7gEo+/qfvXb0fh9qjt2ss6siDIEFacJMZpRC3Wy8nRscdgCA5rSGtNhNXXQFk5RAPPwMFwcrbj9vEDyVfE3IjhQ7Z69TMa14WGD1SJiHO90XEAAAvSmAhQ2YxmUHRsO1AJP1PKO19RC4H6UQDRu5Gns0/qRi2uuH+jbhFdIybC3gTjer0DoG9yr0DXS5eVnDMJS4+QOTV/3B4XYTKogCD4Dv4z3PVv+nOF/T3eW40WdA9QTGpKoPOag85qDzmoPOag85qCUNNQQwqQq1c4hmeVi2eKU5iPda2UYYJBp0ZSs5y9nbruVFT2VvMgAAULp+xmE95ZWFpIoBIJq98NBWGOiRm3b6MWzaxacfNaVs1WMV7siABUdPXIakoje0dsEwTBMEwTBMEwTBMEwTBMEwTBMEwSdDmwW0xQjntHDRoqV0KrfHqiOVCRgLSx3xqKqb1tOCHIAAAAAAkZWzdd28XuP2R1n3sOliLnKrTTotYp+fJRTmZSTrE8ZJkmSZJkmSZJkmSZJkmSZJkmSZJkmSZJkofpKw+H4YSRbSFw98mbCV9yik8XZFlAAAAAAAAAAAAA"
      },
      {
        "key": "logo",
        "label": "Church logo, white works best (optional)",
        "type": "image",
        "default": "data:image/webp;base64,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"
      },
      {
        "key": "bar",
        "label": "Bar colour",
        "type": "color",
        "default": "#4d0b80",
        "shades": true
      },
      {
        "key": "accent",
        "label": "Tab colour",
        "type": "color",
        "default": "#ffde00"
      },
      {
        "key": "ink",
        "label": "Name colour",
        "type": "color",
        "default": "#fff6c4"
      }
    ],
    "html": "<div class=\"rp\">\n  <div class=\"rp-tab\"><span class=\"rp-label\">{{label}}</span></div>\n  <div class=\"rp-bar\"><i class=\"rp-tex\"></i></div>\n  <i class=\"rp-edge\"></i>\n  {{#photo}}<div class=\"rp-photo\">{{image:photo}}</div>{{/photo}}\n  <div class=\"rp-line\"><span class=\"rp-role\">{{role}}</span><span class=\"rp-name\">{{name}}</span></div>\n  {{#logo}}<div class=\"rp-logo\">{{image:logo}}</div>{{/logo}}\n</div>",
    "css": ".rp{position:relative;display:inline-block;height:364px;min-width:1100px;max-width:1860px}\n.rp-tab{position:absolute;left:272px;bottom:138px;height:84px;min-width:900px;padding:0 70px 0 198px;border-radius:0 46px 0 0;background:var(--accent);display:flex;align-items:center}\n.rp-label{font:600 46px/1 Montserrat,Arial,sans-serif;letter-spacing:7px;text-transform:uppercase;color:var(--bar-d)}\n.rp-bar{position:absolute;left:0;right:0;bottom:0;height:144px;border-radius:14px 66px 14px 14px;overflow:hidden;background:var(--bar);box-shadow:0 12px 30px rgba(0,0,0,.35)}\n.rp-tex{position:absolute;inset:0;background:url(/theme-backgrounds/royal-purple-band.webp) center/cover;mix-blend-mode:luminosity;opacity:.45}\n.rp-edge{position:absolute;left:0;right:66px;bottom:139px;height:5px;background:var(--accent)}\n.rp-photo{position:absolute;left:2px;bottom:0;width:450px;height:364px}\n.rp-photo .pkg-img{width:100%;height:100%;object-fit:contain;object-position:left bottom}\n.rp-line{position:relative;display:flex;align-items:center;gap:22px;height:144px;margin-top:220px;padding:0 60px 0 64px;white-space:nowrap;text-shadow:0 4px 12px rgba(20,0,40,.5)}\n.rp-photo~.rp-line{padding-left:470px}\n.rp-logo~.rp-line,.rp-line:has(~.rp-logo){padding-right:350px}\n.rp-role{font:600 54px/1 Montserrat,Arial,sans-serif;text-transform:uppercase;color:#fff;margin-top:12px}\n.rp-name{font:700 94px/1.15 Oswald,Arial,sans-serif;text-transform:uppercase;color:var(--ink)}\n.rp-logo{position:absolute;right:56px;bottom:28px;width:240px;height:88px;display:flex;align-items:center;justify-content:flex-end}\n.rp-logo .pkg-img{max-width:240px;max-height:88px}",
    "animation": {
      "in": [
        [
          ".rp-bar",
          "wipeL",
          0,
          {
            "d": 0.7
          }
        ],
        [
          ".rp-edge",
          "growX",
          0.25
        ],
        [
          ".rp-tab",
          "up",
          0.35,
          {
            "d": 0.5
          }
        ],
        [
          ".rp-photo",
          "up",
          0.4
        ],
        [
          ".rp-role",
          "left",
          0.55
        ],
        [
          ".rp-name",
          "maskUp",
          0.6,
          {
            "d": 0.55
          }
        ],
        [
          ".rp-label",
          "fade",
          0.7
        ],
        [
          ".rp-logo",
          "fade",
          0.8
        ]
      ],
      "out": []
    }
  },
  {
    "format": "mce-graphic@1",
    "version": 1,
    "id": "crossover-now-ministering",
    "name": "Crossover Now Ministering",
    "category": "speaker",
    "color": "#ff0a50",
    "hold": 0,
    "description": "Speaker lower third in the crossover flyer style: event title block with a year dial, a cream label, and a bright bar with a handwritten title, a large name and the church logo. All text, colours and pictures can be changed.",
    "placement": {
      "x": 40,
      "y": 40,
      "scale": 1
    },
    "fields": [
      {
        "key": "tag",
        "label": "Label (leave empty to hide)",
        "type": "text",
        "default": "NOW MINISTERING"
      },
      {
        "key": "role",
        "label": "Handwritten title, e.g. Pastor (leave empty to hide)",
        "type": "text",
        "default": "Pastor"
      },
      {
        "key": "name",
        "label": "Name",
        "type": "text",
        "default": "YOUR NAME"
      },
      {
        "key": "fit",
        "label": "Name layout",
        "type": "select",
        "options": [
          {
            "value": "big",
            "label": "Big name, title beside it"
          },
          {
            "value": "long",
            "label": "Long name, title above it"
          }
        ],
        "default": "big"
      },
      {
        "key": "event",
        "label": "Event title (use | for a new line)",
        "type": "text",
        "default": "CROSS|OVER|SERVICE"
      },
      {
        "key": "year1",
        "label": "Year ending",
        "type": "text",
        "default": "2026"
      },
      {
        "key": "year2",
        "label": "Year starting",
        "type": "text",
        "default": "2027"
      },
      {
        "key": "art",
        "label": "Event artwork (optional, replaces the event title and years)",
        "type": "image",
        "default": ""
      },
      {
        "key": "logo",
        "label": "Church logo, white works best (optional)",
        "type": "image",
        "default": "data:image/webp;base64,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"
      },
      {
        "key": "bar",
        "label": "Name bar colour",
        "type": "color",
        "default": "#fb0a50"
      },
      {
        "key": "block",
        "label": "Event block and logo colour",
        "type": "color",
        "default": "#5c0986"
      },
      {
        "key": "tagbg",
        "label": "Label, event title and ribbon colour",
        "type": "color",
        "default": "#fbe0ae"
      },
      {
        "key": "tagt",
        "label": "Label text colour",
        "type": "color",
        "default": "#5c0986"
      },
      {
        "key": "namet",
        "label": "Name colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "dial",
        "label": "Year dial colour",
        "type": "color",
        "default": "#ff3d55"
      }
    ],
    "html": "<div class=\"cx\">\n<div class=\"cx-block\"><div class=\"cx-art\">{{image:art|event}}<div class=\"cx-dial\"><svg viewBox=\"0 0 300 80\" fill=\"none\"><path d=\"M8.9 67.8 A240 240 0 0 1 291.1 67.8 M24.2 88.9 A214 214 0 0 1 275.8 88.9 M41.0 48.2 L52.8 71.3 M83.8 31.3 L91.0 56.3 M216.2 31.3 L209.0 56.3 M259.0 48.2 L247.2 71.3 \" stroke=\"var(--dial)\" stroke-width=\"2.6\"/><path d=\"M37.8 89.2 L42.7 96.8 M47.0 83.6 L51.5 91.4 M56.5 78.5 L60.6 86.5 M66.2 73.8 L69.9 82.0 M76.2 69.7 L79.4 78.1 M86.3 66.1 L89.1 74.6 M96.7 63.0 L99.0 71.7 M107.2 60.5 L109.0 69.3 M117.8 58.5 L119.2 67.4 M128.5 57.1 L129.4 66.1 M139.2 56.3 L139.7 65.3 M150.0 56.0 L150.0 65.0 M160.8 56.3 L160.3 65.3 M171.5 57.1 L170.6 66.1 M182.2 58.5 L180.8 67.4 M192.8 60.5 L191.0 69.3 M203.3 63.0 L201.0 71.7 M213.7 66.1 L210.9 74.6 M223.8 69.7 L220.6 78.1 M233.8 73.8 L230.1 82.0 M243.5 78.5 L239.4 86.5 M253.0 83.6 L248.5 91.4 M262.2 89.2 L257.3 96.8 \" stroke=\"var(--dial)\" stroke-width=\"1.6\"/><path class=\"cx-needle\" d=\"M154 6 L157 6 L152 78 L145 78 Z\" fill=\"var(--dial)\"/></svg><span class=\"cx-y cx-y1\">{{year1}}</span><span class=\"cx-y cx-y2\">{{year2}}</span></div></div></div>\n<div class=\"cx-main\">{{#tag}}<div class=\"cx-tag\"><span>{{tag}}</span></div>{{/tag}}\n<div class=\"cx-bar\">\n<div class=\"cx-who cx-{{fit}}\"><svg class=\"cx-rib\" viewBox=\"0 0 116 200\" fill=\"none\"><path d=\"M52 -60 C62 34 100 72 220 58\" stroke=\"var(--tagbg)\" stroke-width=\"44\"/></svg>{{#role}}<span class=\"cx-role\">{{role}}</span>{{/role}}<span class=\"cx-name\">{{name|br}}</span></div>\n{{#logo}}<div class=\"cx-logo\">{{image:logo}}</div>{{/logo}}</div></div></div>",
    "css": ".cx{--grain:url(data:image/webp;base64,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);display:flex;align-items:flex-end;min-width:1840px;max-width:1840px}\n.cx-block{flex:none;position:relative;width:430px;height:310px;background:var(--grain) 0 0/440px 200px,var(--block);border-radius:6px 0 0 6px;overflow:hidden}\n.cx-art{position:absolute;inset:0;display:flex;align-items:center;justify-content:center}\n.cx-art .pkg-img{width:360px;height:290px}\n.cx-art .pkg-fallback{padding-top:88px;font:400 77px/.88 'Archivo Black',Arial,sans-serif;letter-spacing:-.04em;color:var(--tagbg);text-align:center;text-transform:uppercase}\n.cx-dial{position:absolute;left:65px;top:8px;width:300px;height:80px}.cx-art .pkg-img~.cx-dial{display:none}\n.cx-dial svg{position:absolute;inset:0;width:300px;height:80px;overflow:visible}\n.cx-y{position:absolute;top:26px;width:60px;font:900 20px/1 Montserrat,sans-serif;color:#fff;text-align:center}.cx-y1{left:92px;transform:rotate(-7deg)}.cx-y2{left:157px;transform:rotate(8deg)}\n.cx-main{flex:1 1 0;min-width:0;display:flex;flex-direction:column;align-items:flex-start}\n.cx-tag{height:66px;padding:0 34px;background:var(--tagbg);border-radius:0 6px 0 0;font:800 34px/66px Montserrat,sans-serif;letter-spacing:.17em;color:var(--tagt);text-transform:uppercase}\n.cx-bar{position:relative;display:flex;align-items:stretch;width:100%;min-height:200px;background:var(--grain) 0 0/440px 200px,var(--bar);border-radius:0 6px 6px 0;overflow:hidden}\n.cx-who{position:relative;flex:1 1 0;min-width:0;display:flex;align-items:center;gap:30px;padding:16px 30px 16px 34px}\n.cx-role{flex:none;font:700 118px/1 'Dancing Script',cursive;color:var(--namet)}\n.cx-name{min-width:0;font:400 118px/1.12 Anton,Impact,sans-serif;color:var(--namet);text-transform:uppercase;white-space:normal}\n.cx-role,.cx-name{position:relative}\n.cx-long{flex-direction:column;align-items:flex-start;justify-content:center;gap:0;padding-top:8px;padding-bottom:10px}\n\n.cx-long .cx-role{font:700 62px/1 'Dancing Script',cursive}.cx-long .cx-name{font:400 84px/1.12 Anton,Impact,sans-serif}\n.cx-rib{position:absolute;right:0;top:0;width:116px;height:200px;overflow:hidden}\n.cx-logo{position:relative;flex:none;width:270px;display:flex;align-items:center;justify-content:center;background:var(--grain) 0 0/440px 200px,var(--block)}.cx-logo .pkg-img{max-width:206px;max-height:150px}\n",
    "animation": {
      "in": [
        [
          ".cx-block",
          "wipeU",
          0,
          {
            "d": 0.7,
            "e": "expo.out"
          }
        ],
        [
          ".cx-art",
          "up",
          0.2
        ],
        [
          ".cx-bar",
          "wipeL",
          0.3,
          {
            "d": 0.8,
            "e": "expo.out"
          }
        ],
        [
          ".cx-tag",
          "wipeU",
          0.7,
          {
            "d": 0.5,
            "e": "expo.out"
          }
        ],
        [
          ".cx-role",
          "left",
          0.75
        ],
        [
          ".cx-name",
          "left",
          0.85
        ],
        [
          ".cx-logo .pkg-img",
          "fade",
          0.95
        ]
      ],
      "out": [],
      "ambient": [
        {
          "sel": ".cx-needle",
          "from": {
            "rotation": -3,
            "svgOrigin": "148 78"
          },
          "to": {
            "rotation": 4,
            "svgOrigin": "148 78"
          },
          "d": 4,
          "yoyo": true
        }
      ]
    },
    "addedAt": "2027-01-01",
    "tags": [
      "speaker",
      "pastor",
      "preacher",
      "minister",
      "now ministering",
      "new year",
      "crossover"
    ]
  },
  {
    "format": "mce-graphic@1",
    "id": "paper-cut-giving",
    "version": 2,
    "name": "Paper Cut Giving",
    "category": "giving",
    "description": "Fullscreen giving slide with one giant account number on a tilted paper-cut panel, a title strip above, the account name below and a scripture line. Every colour can be changed. The panel rises, the strips stretch open and the digits land one by one",
    "color": "#56007f",
    "hold": 0,
    "placement": {
      "x": 0,
      "y": 0,
      "scale": 1
    },
    "fields": [
      {
        "key": "heading",
        "label": "Heading",
        "type": "text",
        "default": "TITHES & OFFERING",
        "maxLength": 40
      },
      {
        "key": "bank",
        "label": "Bank name",
        "type": "text",
        "default": "YOUR BANK NAME",
        "maxLength": 40
      },
      {
        "key": "number",
        "label": "Account number (up to 34 characters)",
        "type": "text",
        "default": "0123456789",
        "maxLength": 34
      },
      {
        "key": "account",
        "label": "Account name (leave empty to hide)",
        "type": "text",
        "default": "YOUR CHURCH ACCOUNT NAME",
        "maxLength": 60
      },
      {
        "key": "verse",
        "label": "Scripture line (leave empty to hide)",
        "type": "text",
        "default": "“Honor the Lord with your wealth.” – Proverbs 3:9",
        "maxLength": 110
      },
      {
        "key": "logo",
        "label": "Church logo, top centre (optional; a white or light logo looks best)",
        "type": "image",
        "default": "data:image/webp;base64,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"
      },
      {
        "key": "church",
        "label": "Church name at the top, shown when there is no logo (leave empty to hide)",
        "type": "text",
        "default": "YOUR CHURCH",
        "maxLength": 40
      },
      {
        "key": "bg",
        "label": "Background colour",
        "type": "color",
        "default": "#56007f",
        "shades": true
      },
      {
        "key": "band",
        "label": "Side shapes colour",
        "type": "color",
        "default": "#ff1150"
      },
      {
        "key": "ribbon",
        "label": "Side ribbons colour",
        "type": "color",
        "default": "#fbe1b0"
      },
      {
        "key": "glow",
        "label": "Background glow colour",
        "type": "color",
        "default": "#4a4fd0"
      },
      {
        "key": "paper",
        "label": "Paper edge colour",
        "type": "color",
        "default": "#f6ecdf"
      },
      {
        "key": "panel",
        "label": "Main panel colour",
        "type": "color",
        "default": "#2d004e"
      },
      {
        "key": "strip",
        "label": "Title strip colour",
        "type": "color",
        "default": "#ff1150"
      },
      {
        "key": "stript",
        "label": "Title colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "bankt",
        "label": "Bank name colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "num",
        "label": "Account number colour",
        "type": "color",
        "default": "#fbe1b0"
      },
      {
        "key": "foot",
        "label": "Account name strip colour",
        "type": "color",
        "default": "#fbe1b0"
      },
      {
        "key": "foott",
        "label": "Account name colour",
        "type": "color",
        "default": "#56007f"
      },
      {
        "key": "verset",
        "label": "Scripture line colour",
        "type": "color",
        "default": "#ecdcf7"
      },
      {
        "key": "topt",
        "label": "Church name colour",
        "type": "color",
        "default": "#ffffff"
      }
    ],
    "html": "\n<div class=\"pc\">\n  <div class=\"pc-bg pkg-fullscreen\"><i class=\"pc-glow\"></i></div>\n  <svg class=\"pc-art\" viewBox=\"0 0 1920 1080\" aria-hidden=\"true\">\n    <g class=\"pc-l\"><path class=\"pc-band\" d=\"M0 516 L330 470 H961 V890 H0Z\"/><path class=\"pc-rib\" d=\"M0 515 C80 510 130 518 190 545 L330 600 V690 L190 625 C130 600 70 592 0 600Z\"/><path class=\"pc-rib\" d=\"M0 690 C60 680 110 672 170 668 L330 650 V730 L170 745 C110 752 60 762 0 775Z\"/></g>\n    <g class=\"pc-r\"><path class=\"pc-band\" d=\"M1920 286 L1590 328 L1480 470 H959 V890 H1920Z\"/><path class=\"pc-rib\" d=\"M1920 408 C1850 404 1815 380 1785 335 L1590 250 V330 L1770 440 C1810 475 1850 492 1920 492Z\"/></g>\n    <path class=\"pc-paper pc-p1\" d=\"M1488 224 L1787 221 L1772 600 L1488 600Z\"/><path class=\"pc-paper pc-p2\" d=\"M110 531 L420 515 L420 868 L180 878Z\"/>\n    <g class=\"pc-board\"><path class=\"pc-shade\" d=\"M150 320 L1760 252 L1757 566 L1822 570 L1814 846 L200 890Z\"/><path class=\"pc-panel\" d=\"M140 302 L1752 234 L1748 552 L1811 554 L1804 827 L190 873Z\"/></g>\n  </svg>\n  <div class=\"pc-top\" data-pkg-maxw=\"900\">{{image:logo|church}}</div>\n  <div class=\"pc-at pc-at-num\"><div class=\"pc-num\" data-pkg-maxw=\"1797\">{{number|chars}}</div></div>\n  <div class=\"pc-at pc-at-bank\"><div class=\"pc-bank\" data-pkg-maxw=\"1400\" data-pkg-maxh=\"66\">{{bank|br}}</div></div>\n  <div class=\"pc-at pc-at-title\"><div class=\"pc-strip pc-s1\"><i></i><span data-pkg-maxw=\"1336\" data-pkg-maxh=\"160\">{{heading|br}}</span></div></div>\n  <div class=\"pc-at pc-at-foot\">\n    {{#account}}<div class=\"pc-strip pc-s2\"><i></i><span data-pkg-maxw=\"1384\" data-pkg-maxh=\"116\">{{account|br}}</span></div>{{/account}}\n    {{#verse}}<div class=\"pc-verse\" data-pkg-maxw=\"1500\" data-pkg-maxh=\"46\">{{verse|br}}</div>{{/verse}}\n  </div>\n</div>\n",
    "css": "\n.pc{position:relative;width:1920px;height:1080px;overflow:hidden}\n.pc-bg{position:absolute;inset:0;background:radial-gradient(ellipse 75% 75% at 50% 45%,var(--bg) 55%,var(--bg-d) 150%)}\n.pc-glow{position:absolute;inset:0;display:block;opacity:.6;background:radial-gradient(ellipse 120px 190px at 0 340px,var(--band),transparent),radial-gradient(ellipse 120px 160px at 1770px 30px,var(--glow),transparent)}\n.pc-art{position:absolute;inset:0;width:1920px;height:1080px;display:block}\n.pc-band{fill:var(--band)}\n.pc-rib{fill:var(--ribbon)}\n.pc-paper{fill:var(--paper)}\n.pc-panel{fill:var(--panel)}\n.pc-shade{fill:#000;opacity:.2}\n.pc-top{position:absolute;left:50%;transform:translateX(-50%);display:flex;align-items:center;justify-content:center;max-width:900px;white-space:nowrap;font:800 34px/1.1 Montserrat,Arial,sans-serif;letter-spacing:.06em;text-transform:uppercase;text-align:center;color:var(--topt)}\n.pc-top{top:22px;height:84px}\n.pc-top .pkg-img{height:84px;max-width:520px}\n.pc-at{position:absolute;left:0;width:1920px;height:0;display:flex;align-items:center;justify-content:center;text-align:center;transform:rotate(-2deg)}\n.pc-at-title{top:297px;left:-10px;align-items:flex-end}\n.pc-at-bank{top:361px;left:-9px}\n.pc-at-num{top:594px;left:0}\n.pc-at-foot{top:812px;left:10px;flex-direction:column;justify-content:flex-start;gap:30px}\n.pc-strip{position:relative;flex:none;max-width:1500px;padding:18px 82px}\n.pc-strip i{position:absolute;inset:0;display:block;box-shadow:0 8px 20px rgba(0,0,0,.22)}\n.pc-strip span{position:relative;display:block;white-space:normal;text-wrap:balance;text-transform:uppercase}\n.pc-s1 i{background:var(--strip)}\n.pc-s1>span{font:italic 800 76px/1 Montserrat,Arial,sans-serif;color:var(--stript)}\n.pc-s2{padding:28px 58px}\n.pc-s2 i{background:var(--foot)}\n.pc-s2>span{font:italic 800 54px/1.04 Montserrat,Arial,sans-serif;color:var(--foott)}\n.pc-bank{max-width:1400px;white-space:normal;text-wrap:balance;font:900 62px/1 Montserrat,Arial,sans-serif;letter-spacing:.03em;text-transform:uppercase;color:var(--bankt)}\n.pc-num{flex:none;transform:scaleX(.84);white-space:nowrap;font:400 356px/1.1 Anton,Impact,sans-serif;letter-spacing:.012em;color:var(--num)}\n.pc-num .w{display:inline-block;white-space:nowrap}\n.pc-num .ch{display:inline-block}\n.pc-at-foot .pc-verse:first-child{margin-top:98px}\n.pc-verse{flex:none;max-width:1500px;white-space:normal;text-wrap:balance;font:italic 800 36px/1.15 Montserrat,Arial,sans-serif;color:var(--verset)}\n",
    "animation": {
      "in": [
        [
          ".pc-bg",
          "fade",
          0,
          {
            "d": 0.4
          }
        ],
        {
          "sel": ".pc-l",
          "from": {
            "x": -980
          },
          "to": {
            "x": 0
          },
          "at": 0.1,
          "d": 0.7,
          "e": "expo.out"
        },
        {
          "sel": ".pc-r",
          "from": {
            "x": 980
          },
          "to": {
            "x": 0
          },
          "at": 0.1,
          "d": 0.7,
          "e": "expo.out"
        },
        {
          "sel": ".pc-p1",
          "from": {
            "x": 160,
            "y": -60,
            "opacity": 0
          },
          "to": {
            "x": 0,
            "y": 0,
            "opacity": 1
          },
          "at": 0.4,
          "d": 0.55,
          "e": "expo.out"
        },
        {
          "sel": ".pc-p2",
          "from": {
            "x": -160,
            "y": 60,
            "opacity": 0
          },
          "to": {
            "x": 0,
            "y": 0,
            "opacity": 1
          },
          "at": 0.4,
          "d": 0.55,
          "e": "expo.out"
        },
        {
          "sel": ".pc-board",
          "from": {
            "y": 900
          },
          "to": {
            "y": 0
          },
          "at": 0.25,
          "d": 0.65,
          "e": "expo.out"
        },
        [
          ".pc-top",
          "fade",
          0.5,
          {
            "d": 0.5
          }
        ],
        {
          "sel": ".pc-s1 i",
          "from": {
            "scaleX": 0,
            "transformOrigin": "0% 50%"
          },
          "to": {
            "scaleX": 1
          },
          "at": 0.6,
          "d": 0.5,
          "e": "expo.out"
        },
        [
          ".pc-s1 > span",
          "left",
          0.72,
          {
            "d": 0.45
          }
        ],
        [
          ".pc-bank",
          "up",
          0.75,
          {
            "d": 0.45
          }
        ],
        {
          "sel": ".pc-num .ch",
          "from": {
            "y": 120,
            "opacity": 0
          },
          "to": {
            "y": 0,
            "opacity": 1
          },
          "at": 0.8,
          "d": 0.5,
          "e": "back.out(1.5)",
          "s": 0.05,
          "sa": 0.6
        },
        {
          "sel": ".pc-s2 i",
          "from": {
            "scaleX": 0,
            "transformOrigin": "100% 50%"
          },
          "to": {
            "scaleX": 1
          },
          "at": 1.1,
          "d": 0.5,
          "e": "expo.out"
        },
        [
          ".pc-s2 > span",
          "fade",
          1.3,
          {
            "d": 0.35
          }
        ],
        [
          ".pc-verse",
          "up",
          1.4,
          {
            "d": 0.45
          }
        ]
      ],
      "out": [
        {
          "sel": ".pc-num .ch",
          "to": {
            "opacity": 0,
            "y": 60
          },
          "at": 0,
          "d": 0.25,
          "e": "power2.in",
          "s": 0.015,
          "sa": 0.2
        },
        {
          "sel": ".pc-strip > span, .pc-bank, .pc-verse",
          "to": {
            "opacity": 0
          },
          "at": 0,
          "d": 0.2
        },
        {
          "sel": ".pc-strip i",
          "to": {
            "scaleX": 0
          },
          "at": 0.12,
          "d": 0.3,
          "e": "power3.in"
        },
        {
          "sel": ".pc-p1, .pc-p2",
          "to": {
            "opacity": 0
          },
          "at": 0.2,
          "d": 0.2
        },
        {
          "sel": ".pc-board",
          "to": {
            "y": 1000
          },
          "at": 0.25,
          "d": 0.45,
          "e": "power3.in"
        },
        {
          "sel": ".pc-l",
          "to": {
            "x": -980
          },
          "at": 0.35,
          "d": 0.4,
          "e": "power3.in"
        },
        {
          "sel": ".pc-r",
          "to": {
            "x": 980
          },
          "at": 0.35,
          "d": 0.4,
          "e": "power3.in"
        },
        {
          "sel": ".pc-top",
          "to": {
            "opacity": 0
          },
          "at": 0.3,
          "d": 0.25
        },
        {
          "sel": ".pc-bg",
          "to": {
            "opacity": 0
          },
          "at": 0.65,
          "d": 0.35
        }
      ]
    },
    "addedAt": "2027-01-02",
    "tags": [
      "giving",
      "offering",
      "tithe",
      "bank",
      "account number",
      "donate",
      "purple"
    ]
  },
  {
    "format": "mce-graphic@1",
    "id": "paper-cut-declaration",
    "version": 2,
    "name": "Paper Cut Declaration",
    "category": "announcements",
    "description": "Fullscreen slide for a declaration, theme or big statement in giant capitals on a tilted paper-cut panel. Put *asterisks* around words in the text to show them in the highlight colour. Every colour can be changed. The panel rises and the words follow",
    "color": "#56007f",
    "hold": 0,
    "placement": {
      "x": 0,
      "y": 0,
      "scale": 1
    },
    "fields": [
      {
        "key": "text",
        "label": "Declaration text (press Enter for a new line; put *stars* around words to highlight them)",
        "type": "text",
        "default": "THIS IS OUR YEAR\nOF *OPEN DOORS*\nAND GREAT GRACE\nIN JESUS’ NAME",
        "multiline": true,
        "maxLength": 320
      },
      {
        "key": "logo",
        "label": "Church logo, top centre (optional; a white or light logo looks best)",
        "type": "image",
        "default": "data:image/webp;base64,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"
      },
      {
        "key": "church",
        "label": "Church name at the top, shown when there is no logo (leave empty to hide)",
        "type": "text",
        "default": "YOUR CHURCH",
        "maxLength": 40
      },
      {
        "key": "bg",
        "label": "Background colour",
        "type": "color",
        "default": "#56007f",
        "shades": true
      },
      {
        "key": "band",
        "label": "Side shapes colour",
        "type": "color",
        "default": "#ff1150"
      },
      {
        "key": "ribbon",
        "label": "Side ribbons colour",
        "type": "color",
        "default": "#fbe1b0"
      },
      {
        "key": "glow",
        "label": "Background glow colour",
        "type": "color",
        "default": "#4a4fd0"
      },
      {
        "key": "paper",
        "label": "Paper edge colour",
        "type": "color",
        "default": "#f6ecdf"
      },
      {
        "key": "panel",
        "label": "Main panel colour",
        "type": "color",
        "default": "#2d004e"
      },
      {
        "key": "t",
        "label": "Text colour",
        "type": "color",
        "default": "#fbe1b0"
      },
      {
        "key": "hl",
        "label": "Highlighted words colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "topt",
        "label": "Church name colour",
        "type": "color",
        "default": "#ffffff"
      }
    ],
    "html": "\n<div class=\"pc\">\n  <div class=\"pc-bg pkg-fullscreen\"><i class=\"pc-glow\"></i></div>\n  <svg class=\"pc-art\" viewBox=\"0 0 1920 1080\" aria-hidden=\"true\">\n    <g class=\"pc-l\"><path class=\"pc-band\" d=\"M0 516 L330 470 H961 V890 H0Z\"/><path class=\"pc-rib\" d=\"M0 515 C80 510 130 518 190 545 L330 600 V690 L190 625 C130 600 70 592 0 600Z\"/><path class=\"pc-rib\" d=\"M0 690 C60 680 110 672 170 668 L330 650 V730 L170 745 C110 752 60 762 0 775Z\"/></g>\n    <g class=\"pc-r\"><path class=\"pc-band\" d=\"M1920 286 L1590 328 L1480 470 H959 V890 H1920Z\"/><path class=\"pc-rib\" d=\"M1920 408 C1850 404 1815 380 1785 335 L1590 250 V330 L1770 440 C1810 475 1850 492 1920 492Z\"/></g>\n    <path class=\"pc-paper pc-p1\" d=\"M1494 108 L1820 112 L1807 588 L1494 588Z\"/><path class=\"pc-paper pc-p2\" d=\"M85 613 L400 608 L507 1036 L507 1052 L129 1057Z\"/>\n    <g class=\"pc-board\"><path class=\"pc-shade\" d=\"M122 166 L1800 136 L1796 644 L1834 648 L1825 1028 L156 1058Z\"/><path class=\"pc-panel\" d=\"M111 150 L1790 118 L1785 628 L1823 632 L1814 1012 L145 1043Z\"/></g>\n  </svg>\n  <div class=\"pc-top\" data-pkg-maxw=\"900\">{{image:logo|church}}</div>\n  <div class=\"pc-words\"><div class=\"pc-text\" data-pkg-maxw=\"1580\" data-pkg-maxh=\"826\">{{text|rich}}</div></div>\n</div>\n",
    "css": "\n.pc{position:relative;width:1920px;height:1080px;overflow:hidden}\n.pc-bg{position:absolute;inset:0;background:radial-gradient(ellipse 75% 75% at 50% 45%,var(--bg) 55%,var(--bg-d) 150%)}\n.pc-glow{position:absolute;inset:0;display:block;opacity:.6;background:radial-gradient(ellipse 120px 190px at 0 340px,var(--band),transparent),radial-gradient(ellipse 120px 160px at 1770px 30px,var(--glow),transparent)}\n.pc-art{position:absolute;inset:0;width:1920px;height:1080px;display:block}\n.pc-band{fill:var(--band)}\n.pc-rib{fill:var(--ribbon)}\n.pc-paper{fill:var(--paper)}\n.pc-panel{fill:var(--panel)}\n.pc-shade{fill:#000;opacity:.2}\n.pc-top{position:absolute;left:50%;transform:translateX(-50%);display:flex;align-items:center;justify-content:center;max-width:900px;white-space:nowrap;font:800 34px/1.1 Montserrat,Arial,sans-serif;letter-spacing:.06em;text-transform:uppercase;text-align:center;color:var(--topt)}\n.pc-top{top:22px;height:82px}\n.pc-top .pkg-img{height:82px;max-width:480px}\n.pc-words{position:absolute;left:170px;top:168px;width:1580px;height:826px;display:flex;align-items:center;justify-content:center;transform:rotate(-1deg)}\n.pc-text{flex:none;max-width:1580px;white-space:normal;text-wrap:balance;text-align:center;text-transform:uppercase;font:400 184px/1.13 Anton,Impact,sans-serif;letter-spacing:.012em;color:var(--t)}\n.pc-text .hl{color:var(--hl)}\n",
    "animation": {
      "in": [
        [
          ".pc-bg",
          "fade",
          0,
          {
            "d": 0.4
          }
        ],
        {
          "sel": ".pc-l",
          "from": {
            "x": -980
          },
          "to": {
            "x": 0
          },
          "at": 0.1,
          "d": 0.7,
          "e": "expo.out"
        },
        {
          "sel": ".pc-r",
          "from": {
            "x": 980
          },
          "to": {
            "x": 0
          },
          "at": 0.1,
          "d": 0.7,
          "e": "expo.out"
        },
        {
          "sel": ".pc-p1",
          "from": {
            "x": 160,
            "y": -60,
            "opacity": 0
          },
          "to": {
            "x": 0,
            "y": 0,
            "opacity": 1
          },
          "at": 0.4,
          "d": 0.55,
          "e": "expo.out"
        },
        {
          "sel": ".pc-p2",
          "from": {
            "x": -160,
            "y": 60,
            "opacity": 0
          },
          "to": {
            "x": 0,
            "y": 0,
            "opacity": 1
          },
          "at": 0.4,
          "d": 0.55,
          "e": "expo.out"
        },
        {
          "sel": ".pc-board",
          "from": {
            "y": 900
          },
          "to": {
            "y": 0
          },
          "at": 0.25,
          "d": 0.65,
          "e": "expo.out"
        },
        [
          ".pc-top",
          "fade",
          0.5,
          {
            "d": 0.5
          }
        ],
        {
          "sel": ".pc-text",
          "from": {
            "y": 90,
            "opacity": 0,
            "clipPath": "inset(0% 0% 100% 0%)"
          },
          "to": {
            "y": 0,
            "opacity": 1,
            "clipPath": "inset(0% 0% 0% 0%)"
          },
          "at": 0.65,
          "d": 0.8,
          "e": "power3.out"
        }
      ],
      "out": [
        {
          "sel": ".pc-text",
          "to": {
            "opacity": 0,
            "y": 40
          },
          "at": 0,
          "d": 0.25,
          "e": "power2.in"
        },
        {
          "sel": ".pc-p1, .pc-p2",
          "to": {
            "opacity": 0
          },
          "at": 0.2,
          "d": 0.2
        },
        {
          "sel": ".pc-board",
          "to": {
            "y": 1000
          },
          "at": 0.25,
          "d": 0.45,
          "e": "power3.in"
        },
        {
          "sel": ".pc-l",
          "to": {
            "x": -980
          },
          "at": 0.35,
          "d": 0.4,
          "e": "power3.in"
        },
        {
          "sel": ".pc-r",
          "to": {
            "x": 980
          },
          "at": 0.35,
          "d": 0.4,
          "e": "power3.in"
        },
        {
          "sel": ".pc-top",
          "to": {
            "opacity": 0
          },
          "at": 0.3,
          "d": 0.25
        },
        {
          "sel": ".pc-bg",
          "to": {
            "opacity": 0
          },
          "at": 0.65,
          "d": 0.35
        }
      ]
    },
    "addedAt": "2027-01-02",
    "tags": [
      "declaration",
      "confession",
      "theme",
      "statement",
      "title",
      "text",
      "purple"
    ]
  },
  {
    "format": "mce-graphic@1",
    "id": "paper-cut-giving-bar",
    "version": 2,
    "name": "Paper Cut Giving Bar",
    "category": "giving",
    "description": "Full-width bar along the bottom of the screen with a slanted title tag and bank name, a big account number in the middle and the account name on the right. Made to sit over live video. Every colour can be changed. The bar rises, the tag slides open and the digits land one by one",
    "color": "#2d004e",
    "hold": 0,
    "placement": {
      "x": 0,
      "y": 0,
      "scale": 1
    },
    "fields": [
      {
        "key": "heading",
        "label": "Heading",
        "type": "text",
        "default": "TITHES & OFFERING",
        "maxLength": 40
      },
      {
        "key": "bank",
        "label": "Bank name",
        "type": "text",
        "default": "YOUR BANK NAME",
        "maxLength": 40
      },
      {
        "key": "number",
        "label": "Account number (up to 34 characters)",
        "type": "text",
        "default": "0123456789",
        "maxLength": 34
      },
      {
        "key": "account",
        "label": "Account name (type | for a new line)",
        "type": "text",
        "default": "YOUR CHURCH|ACCOUNT NAME",
        "maxLength": 60
      },
      {
        "key": "panel",
        "label": "Bar colour",
        "type": "color",
        "default": "#2d004e"
      },
      {
        "key": "band",
        "label": "Corner shapes colour",
        "type": "color",
        "default": "#e0226e"
      },
      {
        "key": "ribbon",
        "label": "Corner stripes colour",
        "type": "color",
        "default": "#fbe1b0"
      },
      {
        "key": "strip",
        "label": "Title tag colour",
        "type": "color",
        "default": "#e0226e"
      },
      {
        "key": "stript",
        "label": "Title colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "bankt",
        "label": "Bank name colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "num",
        "label": "Account number colour",
        "type": "color",
        "default": "#fbe1b0"
      },
      {
        "key": "line",
        "label": "Divider lines colour",
        "type": "color",
        "default": "#fbe1b0"
      },
      {
        "key": "namet",
        "label": "Account name colour",
        "type": "color",
        "default": "#ffffff"
      }
    ],
    "html": "\n<div class=\"pb\">\n  <i class=\"pb-bg\"></i>\n  <svg class=\"pb-art\" viewBox=\"0 0 1920 264\" aria-hidden=\"true\"><g class=\"pb-tl\"><path class=\"pb-band\" d=\"M0 0H174L0 35Z\"/><path class=\"pb-rib\" d=\"M174 0H222L0 65V35Z\"/></g><g class=\"pb-br\"><path class=\"pb-rib\" d=\"M1446 264L1920 189V201L1600 264Z\"/><path class=\"pb-band\" d=\"M1600 264L1920 201V264Z\"/></g></svg>\n  <div class=\"pb-left\"><div class=\"pb-tag\"><i></i><span data-pkg-maxw=\"504\" data-pkg-maxh=\"92\">{{heading|br}}</span></div><div class=\"pb-bank\" data-pkg-maxw=\"540\" data-pkg-maxh=\"92\">{{bank|br}}</div></div>\n  <i class=\"pb-line pb-line1\"></i>\n  <div class=\"pb-mid\"><div class=\"pb-num\" data-pkg-maxw=\"930\">{{number|chars}}</div></div>\n  <i class=\"pb-line pb-line2\"></i>\n  <div class=\"pb-right\"><div class=\"pb-name\" data-pkg-maxw=\"452\" data-pkg-maxh=\"172\">{{account|br}}</div></div>\n</div>\n",
    "css": "\n.pb{position:relative;width:1920px;height:264px;overflow:hidden;text-align:center}\n.pb-bg{position:absolute;inset:0;display:block;background:var(--panel)}\n.pb-art{position:absolute;inset:0;width:1920px;height:264px;display:block}\n.pb-band{fill:var(--band)}\n.pb-rib{fill:var(--ribbon)}\n.pb-left{position:absolute;left:44px;top:0;width:580px;height:264px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px}\n.pb-tag{position:relative;max-width:580px;padding:14px 38px}\n.pb-tag i{position:absolute;inset:0;display:block;background:var(--strip);clip-path:polygon(24px 0,100% 0,calc(100% - 24px) 100%,0 100%)}\n.pb-tag>span{position:relative;display:block;white-space:normal;text-wrap:balance;text-transform:uppercase;font:italic 800 45px/1 Montserrat,Arial,sans-serif;color:var(--stript)}\n.pb-bank{max-width:540px;white-space:normal;text-wrap:balance;text-transform:uppercase;font:900 44px/1.02 Montserrat,Arial,sans-serif;color:var(--bankt)}\n.pb-line{position:absolute;top:58px;width:4px;height:150px;display:block;background:var(--line)}\n.pb-line1{left:640px}\n.pb-line2{left:1424px}\n.pb-mid{position:absolute;left:644px;top:0;width:780px;height:264px;display:flex;align-items:center;justify-content:center}\n.pb-num{flex:none;transform:scaleX(.8);white-space:nowrap;font:400 184px/1.1 Anton,Impact,sans-serif;letter-spacing:.012em;color:var(--num)}\n.pb-num .w{display:inline-block;white-space:nowrap}\n.pb-num .ch{display:inline-block}\n.pb-right{position:absolute;left:1444px;top:0;width:452px;height:230px;display:flex;align-items:center;justify-content:center}\n.pb-name{max-width:100%;white-space:normal;text-wrap:balance;text-transform:uppercase;font:800 38px/1.12 Montserrat,Arial,sans-serif;color:var(--namet)}\n",
    "animation": {
      "in": [
        {
          "sel": ".pb-bg",
          "from": {
            "yPercent": 101
          },
          "to": {
            "yPercent": 0
          },
          "at": 0,
          "d": 0.55,
          "e": "expo.out"
        },
        {
          "sel": ".pb-tl",
          "from": {
            "x": -240
          },
          "to": {
            "x": 0
          },
          "at": 0.3,
          "d": 0.5,
          "e": "expo.out"
        },
        {
          "sel": ".pb-br",
          "from": {
            "x": 490
          },
          "to": {
            "x": 0
          },
          "at": 0.3,
          "d": 0.5,
          "e": "expo.out"
        },
        {
          "sel": ".pb-tag i",
          "from": {
            "scaleX": 0,
            "transformOrigin": "0% 50%"
          },
          "to": {
            "scaleX": 1
          },
          "at": 0.35,
          "d": 0.45,
          "e": "expo.out"
        },
        [
          ".pb-tag > span",
          "left",
          0.45,
          {
            "d": 0.4
          }
        ],
        [
          ".pb-bank",
          "up",
          0.5,
          {
            "d": 0.4
          }
        ],
        [
          ".pb-line",
          "growY",
          0.5,
          {
            "d": 0.4
          }
        ],
        {
          "sel": ".pb-num .ch",
          "from": {
            "y": 70,
            "opacity": 0
          },
          "to": {
            "y": 0,
            "opacity": 1
          },
          "at": 0.55,
          "d": 0.45,
          "e": "back.out(1.5)",
          "s": 0.04,
          "sa": 0.5
        },
        [
          ".pb-name",
          "right",
          0.85,
          {
            "d": 0.45
          }
        ]
      ],
      "out": [
        {
          "sel": ".pb-tag > span, .pb-bank, .pb-name, .pb-num .ch",
          "to": {
            "opacity": 0
          },
          "at": 0,
          "d": 0.2,
          "s": 0.01,
          "sa": 0.12
        },
        {
          "sel": ".pb-line",
          "to": {
            "scaleY": 0
          },
          "at": 0.05,
          "d": 0.2
        },
        {
          "sel": ".pb-tag i",
          "to": {
            "scaleX": 0
          },
          "at": 0.1,
          "d": 0.25,
          "e": "power3.in"
        },
        {
          "sel": ".pb-tl",
          "to": {
            "x": -240
          },
          "at": 0.15,
          "d": 0.3,
          "e": "power3.in"
        },
        {
          "sel": ".pb-br",
          "to": {
            "x": 490
          },
          "at": 0.15,
          "d": 0.3,
          "e": "power3.in"
        },
        {
          "sel": ".pb-bg",
          "to": {
            "yPercent": 101
          },
          "at": 0.3,
          "d": 0.4,
          "e": "power3.in"
        }
      ]
    },
    "addedAt": "2027-01-02",
    "tags": [
      "giving",
      "offering",
      "tithe",
      "bank",
      "account number",
      "donate",
      "lower third",
      "bar",
      "purple"
    ]
  },
  {
    "format": "mce-graphic@1",
    "id": "clean-giving-bar",
    "version": 1,
    "name": "Clean Giving Bar",
    "category": "giving",
    "description": "Slim white giving bar for the bottom of the screen: a solid block with the title and bank name, the account number in heavy figures, a thin divider and the account name. Long numbers get smaller by themselves so they always fit. Every colour can be changed. The block slides open, the bar follows and the number rises in",
    "color": "#3f0071",
    "hold": 0,
    "placement": {
      "x": 40,
      "y": 48,
      "scale": 1
    },
    "fields": [
      {
        "key": "heading",
        "label": "Heading",
        "type": "text",
        "default": "TITHES & OFFERING",
        "maxLength": 40
      },
      {
        "key": "bank",
        "label": "Bank name",
        "type": "text",
        "default": "YOUR BANK NAME",
        "maxLength": 40
      },
      {
        "key": "number",
        "label": "Account number (up to 34 characters)",
        "type": "text",
        "default": "0123456789",
        "maxLength": 34
      },
      {
        "key": "account",
        "label": "Account name (type | for a new line)",
        "type": "text",
        "default": "YOUR CHURCH|ACCOUNT NAME",
        "maxLength": 60
      },
      {
        "key": "block",
        "label": "Left block colour",
        "type": "color",
        "default": "#3f0071"
      },
      {
        "key": "stript",
        "label": "Title colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "bankt",
        "label": "Bank name colour",
        "type": "color",
        "default": "#c596ee"
      },
      {
        "key": "panel",
        "label": "Bar colour",
        "type": "color",
        "default": "#ffffff"
      },
      {
        "key": "num",
        "label": "Account number colour",
        "type": "color",
        "default": "#4a0033"
      },
      {
        "key": "line",
        "label": "Divider colour",
        "type": "color",
        "default": "#ff2d87"
      },
      {
        "key": "namet",
        "label": "Account name colour",
        "type": "color",
        "default": "#43007a"
      }
    ],
    "html": "\n<div class=\"cg\">\n  <i class=\"cg-bar\"></i><i class=\"cg-block\"></i>\n  <div class=\"cg-left\"><div class=\"cg-title\" data-pkg-maxw=\"490\" data-pkg-maxh=\"46\">{{heading|br}}</div><div class=\"cg-bank\" data-pkg-maxw=\"490\" data-pkg-maxh=\"46\">{{bank|br}}</div></div>\n  <div class=\"cg-mid\"><div class=\"cg-num\" data-pkg-maxw=\"766\">{{number}}</div></div>\n  <i class=\"cg-line\"></i>\n  <div class=\"cg-right\"><div class=\"cg-name\" data-pkg-maxw=\"456\" data-pkg-maxh=\"104\">{{account|br}}</div></div>\n</div>\n",
    "css": "\n.cg{position:relative;width:1840px;height:132px;overflow:hidden}\n.cg-bar{position:absolute;inset:0;display:block;background:var(--panel)}\n.cg-block{position:absolute;left:0;top:0;bottom:0;width:578px;display:block;background:var(--block)}\n.cg-left{position:absolute;left:52px;top:0;width:500px;height:132px;display:flex;flex-direction:column;align-items:flex-start;justify-content:center;gap:6px}\n.cg-title,.cg-bank{flex:none;white-space:nowrap;text-transform:uppercase;font:800 44px/1.02 Montserrat,Arial,sans-serif}\n.cg-title{color:var(--stript)}\n.cg-bank{color:var(--bankt)}\n.cg-mid{position:absolute;left:578px;top:0;width:744px;height:132px;overflow:hidden;display:flex;align-items:center;justify-content:center}\n.cg-num{flex:none;transform:scaleX(.9);white-space:nowrap;font:900 condensed 150px/1 'MCE Archivo','Archivo Black',Arial,sans-serif;color:var(--num)}\n.cg-line{position:absolute;left:1322px;top:8px;width:9px;height:116px;display:block;background:var(--line)}\n.cg-right{position:absolute;left:1358px;top:0;width:456px;height:132px;display:flex;align-items:center}\n.cg-name{flex:none;max-width:456px;white-space:normal;text-wrap:balance;text-transform:uppercase;font:800 40px/1.12 Montserrat,Arial,sans-serif;color:var(--namet)}\n",
    "animation": {
      "in": [
        {
          "sel": ".cg-block",
          "from": {
            "scaleX": 0,
            "transformOrigin": "0% 50%"
          },
          "to": {
            "scaleX": 1
          },
          "at": 0,
          "d": 0.5,
          "e": "expo.out"
        },
        [
          ".cg-bar",
          "wipeL",
          0.12,
          {
            "d": 0.6,
            "e": "expo.out"
          }
        ],
        {
          "sel": ".cg-title, .cg-bank",
          "from": {
            "x": -40,
            "opacity": 0
          },
          "to": {
            "x": 0,
            "opacity": 1
          },
          "at": 0.25,
          "d": 0.45,
          "e": "power3.out",
          "s": 0.08
        },
        {
          "sel": ".cg-num",
          "from": {
            "yPercent": 105
          },
          "to": {
            "yPercent": 0
          },
          "at": 0.45,
          "d": 0.55,
          "e": "expo.out"
        },
        [
          ".cg-line",
          "growY",
          0.55,
          {
            "d": 0.4
          }
        ],
        [
          ".cg-name",
          "left",
          0.65,
          {
            "d": 0.45
          }
        ]
      ],
      "out": [
        {
          "sel": ".cg-title, .cg-bank, .cg-name",
          "to": {
            "opacity": 0
          },
          "at": 0,
          "d": 0.2
        },
        {
          "sel": ".cg-num",
          "to": {
            "yPercent": -105
          },
          "at": 0,
          "d": 0.3,
          "e": "power2.in"
        },
        {
          "sel": ".cg-line",
          "to": {
            "scaleY": 0
          },
          "at": 0.05,
          "d": 0.2
        },
        {
          "sel": ".cg-bar",
          "to": {
            "clipPath": "inset(0% 100% 0% 0%)"
          },
          "at": 0.2,
          "d": 0.4,
          "e": "power3.in"
        },
        {
          "sel": ".cg-block",
          "to": {
            "scaleX": 0
          },
          "at": 0.35,
          "d": 0.35,
          "e": "power3.in"
        }
      ]
    },
    "addedAt": "2027-01-02",
    "tags": [
      "giving",
      "offering",
      "tithe",
      "bank",
      "account number",
      "donate",
      "lower third",
      "bar",
      "white",
      "simple"
    ]
  },
  {
    "format": "mce-graphic@1",
    "id": "first-time-here",
    "version": 1,
    "name": "First Time Here",
    "category": "welcome",
    "description": "Fullscreen welcome for visitors: huge chunky letters on the left, a hand-drawn arrow to a torn paper note, and a line telling them where to go. Words get smaller by themselves so they always fit, and every colour can be changed. The letters bounce up one by one, the arrow draws itself and the note slaps down; the outro clears it all away",
    "color": "#c8000a",
    "hold": 0,
    "placement": {
      "x": 0,
      "y": 0,
      "scale": 1
    },
    "fields": [
      {
        "key": "headline",
        "label": "Big words (type | for a new line)",
        "type": "text",
        "default": "FIRST|TIME|HERE?",
        "maxLength": 40
      },
      {
        "key": "tagline",
        "label": "Paper note (type | for a new line)",
        "type": "text",
        "default": "We’d love to|meet you!",
        "maxLength": 50
      },
      {
        "key": "message",
        "label": "Message (type | for a new line)",
        "type": "text",
        "default": "Come say hello|at the welcome|desk after the|service.",
        "multiline": true,
        "maxLength": 120
      },
      {
        "key": "logo",
        "label": "Church logo, top left (optional; a white or light logo looks best)",
        "type": "image",
        "default": "data:image/webp;base64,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"
      },
      {
        "key": "church",
        "label": "Church name, shown when there is no logo (leave empty to hide)",
        "type": "text",
        "default": "YOUR CHURCH",
        "maxLength": 40
      },
      {
        "key": "bg",
        "label": "Background colour",
        "type": "color",
        "default": "#c8000a",
        "shades": true
      },
      {
        "key": "t",
        "label": "Big letters and logo text colour",
        "type": "color",
        "default": "#fffdfa"
      },
      {
        "key": "tag",
        "label": "Tag colour",
        "type": "color",
        "default": "#ffd400"
      },
      {
        "key": "tagt",
        "label": "Tag text colour",
        "type": "color",
        "default": "#0d0905"
      },
      {
        "key": "mark",
        "label": "Hand-drawn marks colour",
        "type": "color",
        "default": "#ffd400"
      },
      {
        "key": "msgt",
        "label": "Message colour",
        "type": "color",
        "default": "#fffdfa"
      },
      {
        "key": "torn",
        "label": "Torn corner colour",
        "type": "color",
        "default": "#5c0008"
      }
    ],
    "html": "\n<div class=\"rd\">\n  <div class=\"rd-bg pkg-fullscreen\"><i></i><b></b></div>\n  <svg class=\"fh-art\" viewBox=\"0 0 1920 1080\" aria-hidden=\"true\"><g class=\"fh-corner\"><path class=\"fh-edge\" d=\"M870 1084L885 1078L899 1069L917 1072L930 1059L947 1057L964 1059L977 1046L994 1044L1010 1041L1023 1029L1039 1025L1056 1026L1071 1020L1088 1018L1101 1007L1116 1000L1131 992L1148 991L1166 994L1180 986L1197 986L1211 978L1228 977L1242 966L1257 961L1274 963L1290 962L1305 955L1319 946L1335 941L1350 937L1366 933L1383 937L1398 929L1415 932L1431 930L1446 919L1462 916L1478 915L1493 907L1510 907L1527 912L1542 902L1559 903L1574 895L1591 896L1608 900L1624 891L1638 883L1653 876L1670 876L1685 867L1701 861L1718 861L1736 864L1751 856L1766 849L1783 846L1797 835L1814 834L1828 825L1845 824L1863 826L1876 812L1893 809L1909 806L1925 800L1925 1085Z\" transform=\"translate(-3 -9)\"/><path class=\"fh-torn\" d=\"M870 1084L885 1078L899 1069L917 1072L930 1059L947 1057L964 1059L977 1046L994 1044L1010 1041L1023 1029L1039 1025L1056 1026L1071 1020L1088 1018L1101 1007L1116 1000L1131 992L1148 991L1166 994L1180 986L1197 986L1211 978L1228 977L1242 966L1257 961L1274 963L1290 962L1305 955L1319 946L1335 941L1350 937L1366 933L1383 937L1398 929L1415 932L1431 930L1446 919L1462 916L1478 915L1493 907L1510 907L1527 912L1542 902L1559 903L1574 895L1591 896L1608 900L1624 891L1638 883L1653 876L1670 876L1685 867L1701 861L1718 861L1736 864L1751 856L1766 849L1783 846L1797 835L1814 834L1828 825L1845 824L1863 826L1876 812L1893 809L1909 806L1925 800L1925 1085Z\"/></g></svg>\n  <div class=\"rd-logo\" data-pkg-maxw=\"760\">{{image:logo|church}}</div>\n  <svg class=\"fh-art\" viewBox=\"0 0 1920 1080\" aria-hidden=\"true\"><path class=\"rd-mark fh-line\" d=\"M812 508C842 428 902 374 1000 368\"/><path class=\"rd-mark fh-head\" d=\"M944 346L1004 368L958 420\"/></svg>\n  <div class=\"fh-left\"><div class=\"rd-big fh-big\" data-pkg-maxw=\"880\" data-pkg-maxh=\"810\">{{headline|chars}}</div></div>\n  <div class=\"fh-note\"><svg class=\"fh-art\" viewBox=\"0 0 1920 1080\" aria-hidden=\"true\"><path class=\"fh-shade\" d=\"M1018 199L1030 195L1043 195L1056 192L1069 189L1082 190L1096 194L1109 194L1122 193L1135 186L1148 185L1160 181L1173 178L1186 174L1199 173L1213 178L1226 179L1239 178L1252 177L1264 170L1277 166L1290 167L1304 167L1317 168L1330 168L1342 159L1355 159L1368 159L1381 156L1394 151L1407 150L1419 145L1433 150L1447 151L1459 148L1472 143L1485 145L1498 142L1511 143L1524 142L1537 138L1550 134L1563 133L1576 130L1588 125L1601 123L1615 126L1627 119L1640 116L1653 118L1666 115L1679 115L1692 114L1705 111L1719 115L1731 109L1744 107L1757 103L1770 104L1783 101L1796 99L1809 101L1824 98L1824 111L1821 125L1828 138L1832 151L1834 164L1830 178L1830 191L1835 204L1837 218L1840 231L1839 244L1844 257L1840 271L1837 285L1836 299L1838 312L1839 325L1848 338L1850 351L1846 365L1850 375L1837 379L1824 377L1811 380L1798 380L1785 386L1773 391L1760 391L1747 396L1734 396L1721 392L1708 396L1696 403L1683 405L1670 407L1656 403L1644 406L1631 409L1618 413L1605 407L1592 411L1579 415L1567 420L1554 422L1541 423L1528 420L1515 425L1502 428L1489 427L1476 430L1463 425L1450 431L1437 431L1424 430L1411 434L1398 431L1385 435L1373 440L1360 442L1347 447L1334 447L1321 450L1308 445L1295 445L1282 448L1270 456L1257 458L1244 460L1231 462L1218 464L1205 459L1192 465L1180 469L1166 464L1153 466L1140 463L1127 468L1114 467L1101 470L1088 470L1075 472L1063 476L1046 480L1044 467L1048 453L1050 440L1050 426L1044 414L1043 400L1043 387L1041 374L1041 360L1037 347L1036 334L1035 321L1030 308L1032 294L1033 281L1025 268L1028 254L1029 241L1026 228L1017 215L1018 202Z\" transform=\"translate(5 12)\"/><path class=\"rd-tag\" d=\"M1018 199L1030 195L1043 195L1056 192L1069 189L1082 190L1096 194L1109 194L1122 193L1135 186L1148 185L1160 181L1173 178L1186 174L1199 173L1213 178L1226 179L1239 178L1252 177L1264 170L1277 166L1290 167L1304 167L1317 168L1330 168L1342 159L1355 159L1368 159L1381 156L1394 151L1407 150L1419 145L1433 150L1447 151L1459 148L1472 143L1485 145L1498 142L1511 143L1524 142L1537 138L1550 134L1563 133L1576 130L1588 125L1601 123L1615 126L1627 119L1640 116L1653 118L1666 115L1679 115L1692 114L1705 111L1719 115L1731 109L1744 107L1757 103L1770 104L1783 101L1796 99L1809 101L1824 98L1824 111L1821 125L1828 138L1832 151L1834 164L1830 178L1830 191L1835 204L1837 218L1840 231L1839 244L1844 257L1840 271L1837 285L1836 299L1838 312L1839 325L1848 338L1850 351L1846 365L1850 375L1837 379L1824 377L1811 380L1798 380L1785 386L1773 391L1760 391L1747 396L1734 396L1721 392L1708 396L1696 403L1683 405L1670 407L1656 403L1644 406L1631 409L1618 413L1605 407L1592 411L1579 415L1567 420L1554 422L1541 423L1528 420L1515 425L1502 428L1489 427L1476 430L1463 425L1450 431L1437 431L1424 430L1411 434L1398 431L1385 435L1373 440L1360 442L1347 447L1334 447L1321 450L1308 445L1295 445L1282 448L1270 456L1257 458L1244 460L1231 462L1218 464L1205 459L1192 465L1180 469L1166 464L1153 466L1140 463L1127 468L1114 467L1101 470L1088 470L1075 472L1063 476L1046 480L1044 467L1048 453L1050 440L1050 426L1044 414L1043 400L1043 387L1041 374L1041 360L1037 347L1036 334L1035 321L1030 308L1032 294L1033 281L1025 268L1028 254L1029 241L1026 228L1017 215L1018 202Z\"/></svg><div class=\"fh-notebox\"><div class=\"fh-notet\" data-pkg-maxw=\"700\" data-pkg-maxh=\"232\">{{tagline|words}}</div></div></div>\n  <div class=\"fh-msgbox\"><div class=\"fh-msg\" data-pkg-maxw=\"800\" data-pkg-maxh=\"400\">{{message|words}}</div></div>\n  <i class=\"rd-grain\"></i>\n</div>\n",
    "css": "\n.rd{position:relative;width:1920px;height:1080px;overflow:hidden}\n.rd-bg{position:absolute;inset:0;background:var(--bg)}\n.rd-bg i{position:absolute;inset:0;display:block;background:linear-gradient(118deg,var(--bg-d) 0%,transparent 24%,transparent 34%,var(--bg-d) 58%,transparent 80%,var(--bg-d) 108%);opacity:.75}\n.rd-grain{position:absolute;z-index:2;inset:0;display:block;opacity:.13;background:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='300' height='300'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.75' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1.5 0 0 0 -.62'/%3E%3C/filter%3E%3Crect width='300' height='300' filter='url(%23n)'/%3E%3C/svg%3E\")}\n.rd-bg b{position:absolute;inset:0;display:block;opacity:.3;background:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='300' height='300'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.75' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1.5 0 0 0 -.62'/%3E%3C/filter%3E%3Crect width='300' height='300' filter='url(%23n)'/%3E%3C/svg%3E\")}\n.rd-logo{position:absolute;display:flex;align-items:center;white-space:nowrap;font:800 38px/1.1 Montserrat,Arial,sans-serif;letter-spacing:.04em;text-transform:uppercase;color:var(--t)}\n.rd-big{flex:none;white-space:nowrap;text-transform:uppercase;font:400 300px/1 'MCE Bubble','Archivo Black',Arial,sans-serif;letter-spacing:-.01em;color:var(--t)}\n.rd-big .w,.rd-big .ch{display:inline-block}\n.rd-big .ch{transform:rotate(-2deg)}\n.rd-big .ch:nth-child(3n+2){transform:rotate(2deg) translateY(1.5%)}\n.rd-big .ch:nth-child(3n){transform:rotate(-1deg) translateY(-1.5%)}\n.rd-tag{fill:var(--tag)}\n.rd-mark{fill:none;stroke:var(--mark);stroke-linecap:round;stroke-linejoin:round}\n.fh-art{position:absolute;inset:0;width:1920px;height:1080px;display:block}\n.fh-torn{fill:var(--torn)}\n.fh-edge{fill:var(--bg-l)}\n.fh-shade{fill:#000;opacity:.22}\n.rd-logo{left:76px;top:42px;height:116px}\n.rd-logo .pkg-img{height:116px;max-width:560px}\n.fh-left{position:absolute;left:72px;top:186px;width:880px;height:830px;display:flex;align-items:center}\n.fh-big{font-size:304px !important;line-height:.87 !important}\n.rd-mark{stroke-width:13}\n.fh-note{position:absolute;inset:0;transform-origin:1434px 290px}\n.fh-notebox{position:absolute;left:1034px;top:170px;width:800px;height:240px;display:flex;align-items:center;justify-content:center;transform:rotate(-7.2deg)}\n.fh-notet{flex:none;max-width:700px;text-align:center;white-space:normal;text-wrap:balance;font:italic 400 122px/.95 'MCE Bubble',Montserrat,Arial,sans-serif;color:var(--tagt)}\n.fh-notet .w,.fh-msg .w{display:inline-block}\n.fh-msgbox{position:absolute;left:1056px;top:506px;width:800px;height:400px}\n.fh-msg{max-width:800px;white-space:normal;font:700 92px/1.06 Montserrat,Arial,sans-serif;letter-spacing:-.01em;color:var(--msgt)}\n",
    "animation": {
      "in": [
        [
          ".rd-bg",
          "fade",
          0,
          {
            "d": 0.35
          }
        ],
        {
          "sel": ".rd-grain",
          "from": {
            "opacity": 0
          },
          "to": {
            "opacity": 0.13
          },
          "at": 0,
          "d": 0.35
        },
        {
          "sel": ".fh-corner",
          "from": {
            "x": 420,
            "y": 320
          },
          "to": {
            "x": 0,
            "y": 0
          },
          "at": 0.1,
          "d": 0.8,
          "e": "expo.out"
        },
        [
          ".rd-logo",
          "down",
          0.25,
          {
            "d": 0.5
          }
        ],
        {
          "sel": ".fh-big .ch",
          "from": {
            "scale": 0,
            "opacity": 0,
            "transformOrigin": "50% 90%"
          },
          "to": {
            "scale": 1,
            "opacity": 1
          },
          "at": 0.3,
          "d": 0.55,
          "e": "back.out(2)",
          "s": 0.06,
          "sa": 0.7
        },
        [
          ".fh-line",
          "draw",
          1.1,
          {
            "d": 0.45
          }
        ],
        [
          ".fh-head",
          "draw",
          1.45,
          {
            "d": 0.25
          }
        ],
        {
          "sel": ".rd-mark",
          "from": {
            "opacity": 0
          },
          "to": {
            "opacity": 1
          },
          "at": 1.1,
          "d": 0.05,
          "s": 0.35
        },
        {
          "sel": ".fh-note",
          "from": {
            "scale": 1.7,
            "rotation": 14,
            "opacity": 0
          },
          "to": {
            "scale": 1,
            "rotation": 0,
            "opacity": 1
          },
          "at": 1.45,
          "d": 0.4,
          "e": "back.out(1.3)"
        },
        {
          "sel": ".fh-notet .w",
          "from": {
            "scale": 0,
            "opacity": 0,
            "transformOrigin": "50% 90%"
          },
          "to": {
            "scale": 1,
            "opacity": 1
          },
          "at": 1.65,
          "d": 0.35,
          "e": "back.out(2)",
          "s": 0.06,
          "sa": 0.7
        },
        {
          "sel": ".fh-msg .w",
          "from": {
            "y": 36,
            "opacity": 0
          },
          "to": {
            "y": 0,
            "opacity": 1
          },
          "at": 1.85,
          "d": 0.45,
          "e": "power3.out",
          "s": 0.05,
          "sa": 0.5
        }
      ],
      "out": [
        {
          "sel": ".fh-msg .w",
          "to": {
            "y": -24,
            "opacity": 0
          },
          "at": 0,
          "d": 0.25,
          "e": "power2.in",
          "s": 0.02,
          "sa": 0.15
        },
        {
          "sel": ".fh-note",
          "to": {
            "x": 1000,
            "rotation": 16
          },
          "at": 0.1,
          "d": 0.45,
          "e": "back.in(1.2)"
        },
        {
          "sel": ".rd-mark",
          "to": {
            "opacity": 0
          },
          "at": 0.1,
          "d": 0.15,
          "s": 0
        },
        {
          "sel": ".fh-big .ch",
          "to": {
            "scale": 0,
            "opacity": 0
          },
          "at": 0.2,
          "d": 0.35,
          "e": "back.in(1.7)",
          "s": 0.03,
          "sa": 0.35,
          "fromEnd": true
        },
        {
          "sel": ".rd-logo",
          "to": {
            "y": -180
          },
          "at": 0.45,
          "d": 0.35,
          "e": "power3.in"
        },
        {
          "sel": ".fh-corner",
          "to": {
            "x": 420,
            "y": 320
          },
          "at": 0.45,
          "d": 0.4,
          "e": "power3.in"
        },
        {
          "sel": ".rd-bg, .rd-grain",
          "to": {
            "opacity": 0
          },
          "at": 0.8,
          "d": 0.35
        }
      ]
    },
    "addedAt": "2027-01-02",
    "tags": [
      "welcome",
      "visitor",
      "first time",
      "guest",
      "new here",
      "connect",
      "red",
      "bubble",
      "fun"
    ]
  },
  {
    "format": "mce-graphic@1",
    "id": "welcome-to-church",
    "version": 1,
    "name": "Welcome To Church",
    "category": "welcome",
    "description": "Fullscreen opening title in huge chunky letters with a small tag between the words and hand-drawn rays at the sides. Words get smaller by themselves so they always fit, and every colour can be changed. The letters bounce up one by one, the tag stamps in and the rays burst out; the outro drops it all away",
    "color": "#c8000a",
    "hold": 0,
    "placement": {
      "x": 0,
      "y": 0,
      "scale": 1
    },
    "fields": [
      {
        "key": "line1",
        "label": "First big word",
        "type": "text",
        "default": "WELCOME",
        "maxLength": 20
      },
      {
        "key": "tagline",
        "label": "Small tag (leave empty to hide)",
        "type": "text",
        "default": "TO",
        "maxLength": 8
      },
      {
        "key": "line2",
        "label": "Second big word",
        "type": "text",
        "default": "CHURCH",
        "maxLength": 20
      },
      {
        "key": "logo",
        "label": "Church logo, top centre (optional; a white or light logo looks best)",
        "type": "image",
        "default": "data:image/webp;base64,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"
      },
      {
        "key": "church",
        "label": "Church name, shown when there is no logo (leave empty to hide)",
        "type": "text",
        "default": "YOUR CHURCH",
        "maxLength": 40
      },
      {
        "key": "bg",
        "label": "Background colour",
        "type": "color",
        "default": "#c8000a",
        "shades": true
      },
      {
        "key": "t",
        "label": "Big letters and logo text colour",
        "type": "color",
        "default": "#fffdfa"
      },
      {
        "key": "tag",
        "label": "Tag colour",
        "type": "color",
        "default": "#ffd400"
      },
      {
        "key": "tagt",
        "label": "Tag text colour",
        "type": "color",
        "default": "#0d0905"
      },
      {
        "key": "mark",
        "label": "Hand-drawn marks colour",
        "type": "color",
        "default": "#ffd400"
      }
    ],
    "html": "\n<div class=\"rd\">\n  <div class=\"rd-bg pkg-fullscreen\"><i></i><b></b></div>\n  <div class=\"rd-logo\" data-pkg-maxw=\"1100\">{{image:logo|church}}</div>\n  <div class=\"wc-row wc-row1\"><div class=\"wc-lift\"><div class=\"rd-big wc-1\" data-pkg-maxw=\"1710\">{{line1|chars}}</div></div></div>\n  <div class=\"wc-row wc-row2\">\n    <svg class=\"wc-rays\" viewBox=\"0 0 130 240\" aria-hidden=\"true\"><path class=\"rd-mark\" d=\"M112 66L48 26\"/><path class=\"rd-mark\" d=\"M104 122L14 124\"/><path class=\"rd-mark\" d=\"M116 176L56 222\"/></svg>\n    {{#tagline}}<div class=\"wc-tag\"><i></i><span data-pkg-maxw=\"190\" data-pkg-maxh=\"200\">{{tagline}}</span></div>{{/tagline}}\n    <div class=\"wc-lift\"><div class=\"rd-big wc-2\" data-pkg-maxw=\"1260\">{{line2|chars}}</div></div>\n    <svg class=\"wc-rays\" viewBox=\"0 0 130 240\" aria-hidden=\"true\"><path class=\"rd-mark\" d=\"M14 72L90 18\"/><path class=\"rd-mark\" d=\"M18 126L116 112\"/><path class=\"rd-mark\" d=\"M14 172L92 222\"/></svg>\n  </div>\n  <i class=\"rd-grain\"></i>\n</div>\n",
    "css": "\n.rd{position:relative;width:1920px;height:1080px;overflow:hidden}\n.rd-bg{position:absolute;inset:0;background:var(--bg)}\n.rd-bg i{position:absolute;inset:0;display:block;background:linear-gradient(118deg,var(--bg-d) 0%,transparent 24%,transparent 34%,var(--bg-d) 58%,transparent 80%,var(--bg-d) 108%);opacity:.75}\n.rd-grain{position:absolute;z-index:2;inset:0;display:block;opacity:.13;background:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='300' height='300'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.75' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1.5 0 0 0 -.62'/%3E%3C/filter%3E%3Crect width='300' height='300' filter='url(%23n)'/%3E%3C/svg%3E\")}\n.rd-bg b{position:absolute;inset:0;display:block;opacity:.3;background:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='300' height='300'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.75' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1.5 0 0 0 -.62'/%3E%3C/filter%3E%3Crect width='300' height='300' filter='url(%23n)'/%3E%3C/svg%3E\")}\n.rd-logo{position:absolute;display:flex;align-items:center;white-space:nowrap;font:800 38px/1.1 Montserrat,Arial,sans-serif;letter-spacing:.04em;text-transform:uppercase;color:var(--t)}\n.rd-big{flex:none;white-space:nowrap;text-transform:uppercase;font:400 300px/1 'MCE Bubble','Archivo Black',Arial,sans-serif;letter-spacing:-.01em;color:var(--t)}\n.rd-big .w,.rd-big .ch{display:inline-block}\n.rd-big .ch{transform:rotate(-2deg)}\n.rd-big .ch:nth-child(3n+2){transform:rotate(2deg) translateY(1.5%)}\n.rd-big .ch:nth-child(3n){transform:rotate(-1deg) translateY(-1.5%)}\n.rd-tag{fill:var(--tag)}\n.rd-mark{fill:none;stroke:var(--mark);stroke-linecap:round;stroke-linejoin:round}\n.rd-logo{left:0;right:0;margin:0 auto;width:max-content;justify-content:center;top:68px;height:172px}\n.rd-logo .pkg-img{height:172px;max-width:900px}\n.rd-logo{font-size:54px !important}\n.wc-row{position:absolute;left:0;width:1920px;height:340px;display:flex;align-items:center;justify-content:center}\n.wc-row1{top:290px}\n.wc-row2{top:650px;gap:26px}\n.wc-1,.wc-2{font-size:352px !important;line-height:.8 !important}\n.wc-lift{flex:none;transform:scaleY(1.13)}\n.wc-1 .ch:first-child,.wc-1 .ch:last-child{font-size:110%;vertical-align:-.05em}\n.wc-rays{flex:none;width:130px;height:240px;display:block}\n.rd-mark{stroke-width:19}\n.wc-tag{position:relative;z-index:1;flex:none;width:250px;height:226px;display:flex;align-items:center;justify-content:center;transform:rotate(-8deg)}\n.wc-tag i{position:absolute;inset:0;display:block;border-radius:24px;background:var(--tag)}\n.wc-tag span{position:relative;left:-9px;flex:none;white-space:nowrap;text-transform:uppercase;font:italic 400 168px/1 'MCE Bubble',Montserrat,Arial,sans-serif;color:var(--tagt)}\n",
    "animation": {
      "in": [
        [
          ".rd-bg",
          "fade",
          0,
          {
            "d": 0.35
          }
        ],
        {
          "sel": ".rd-grain",
          "from": {
            "opacity": 0
          },
          "to": {
            "opacity": 0.13
          },
          "at": 0,
          "d": 0.35
        },
        [
          ".rd-logo",
          "down",
          0.2,
          {
            "d": 0.5
          }
        ],
        {
          "sel": ".wc-1 .ch",
          "from": {
            "scale": 0,
            "opacity": 0,
            "transformOrigin": "50% 90%"
          },
          "to": {
            "scale": 1,
            "opacity": 1
          },
          "at": 0.25,
          "d": 0.55,
          "e": "back.out(2)",
          "s": 0.06,
          "sa": 0.7
        },
        {
          "sel": ".wc-2 .ch",
          "from": {
            "scale": 0,
            "opacity": 0,
            "transformOrigin": "50% 90%"
          },
          "to": {
            "scale": 1,
            "opacity": 1
          },
          "at": 0.65,
          "d": 0.55,
          "e": "back.out(2)",
          "s": 0.06,
          "sa": 0.7
        },
        {
          "sel": ".wc-tag",
          "from": {
            "scale": 2.4,
            "opacity": 0
          },
          "to": {
            "scale": 1,
            "opacity": 1
          },
          "at": 1.2,
          "d": 0.35,
          "e": "back.out(1.6)"
        },
        [
          ".rd-mark",
          "draw",
          1.45,
          {
            "d": 0.3,
            "s": 0.03
          }
        ],
        {
          "sel": ".rd-mark",
          "from": {
            "opacity": 0
          },
          "to": {
            "opacity": 1
          },
          "at": 1.45,
          "d": 0.05,
          "s": 0.03
        }
      ],
      "out": [
        {
          "sel": ".rd-mark",
          "to": {
            "opacity": 0
          },
          "at": 0,
          "d": 0.15,
          "s": 0
        },
        {
          "sel": ".wc-tag",
          "to": {
            "scale": 0
          },
          "at": 0.05,
          "d": 0.3,
          "e": "back.in(1.8)"
        },
        {
          "sel": ".wc-2 .ch",
          "to": {
            "scale": 0,
            "opacity": 0
          },
          "at": 0.15,
          "d": 0.35,
          "e": "back.in(1.7)",
          "s": 0.03,
          "sa": 0.25,
          "fromEnd": true
        },
        {
          "sel": ".wc-1 .ch",
          "to": {
            "scale": 0,
            "opacity": 0
          },
          "at": 0.35,
          "d": 0.35,
          "e": "back.in(1.7)",
          "s": 0.03,
          "sa": 0.25,
          "fromEnd": true
        },
        {
          "sel": ".rd-logo",
          "to": {
            "y": -260
          },
          "at": 0.55,
          "d": 0.35,
          "e": "power3.in"
        },
        {
          "sel": ".rd-bg, .rd-grain",
          "to": {
            "opacity": 0
          },
          "at": 0.85,
          "d": 0.35
        }
      ]
    },
    "addedAt": "2027-01-02",
    "tags": [
      "welcome",
      "church",
      "opening",
      "title",
      "start",
      "red",
      "bubble",
      "fun"
    ]
  }
];
