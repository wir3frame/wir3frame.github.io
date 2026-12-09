# Third-party software in BX

BX runs its rules engine in your browser. These packages ship with it, in `engine/`. Each Python wheel
carries its full license text in its `*.dist-info/` folder.

| Package | Version | License | Source |
|---|---|---|---|
| bxapi | 0.13.0 (commit bf511aa) | MIT, and OGL 1.0a for its recorded rules content | https://github.com/mmacy/bxapi |
| osrlib | 2.22.0 | MIT, and OGL 1.0a for its rules content | https://pypi.org/project/osrlib/ |
| Pyodide (CPython 3.14 for WebAssembly) | 314.0.8 | MPL-2.0 (CPython: PSF-2.0) | https://pyodide.org |
| pydantic, pydantic-core | 2.12.5, 2.41.5 | MIT | https://github.com/pydantic/pydantic |
| annotated-types, typing-inspection | 0.7.0, 0.4.2 | MIT | https://github.com/annotated-types/annotated-types |
| typing-extensions | 4.16.0 | PSF-2.0 | https://github.com/python/typing_extensions |
| FastAPI | 0.165.0 | MIT | https://github.com/fastapi/fastapi |
| Starlette | 1.10.0 | BSD-3-Clause | https://github.com/encode/starlette |
| AnyIO | 4.16.0 | MIT | https://github.com/agronholm/anyio |
| idna | 3.20 | BSD-3-Clause | https://github.com/kjd/idna |
| annotated-doc | 0.0.7 | MIT | https://github.com/fastapi/annotated-doc |
| OpenTelemetry API | 1.45.2 | Apache-2.0 | https://github.com/open-telemetry/opentelemetry-python |
| pydantic-settings | 2.16.3 | MIT | https://github.com/pydantic/pydantic-settings |
| python-dotenv | 1.2.4 | BSD-3-Clause | https://github.com/theskumar/python-dotenv |

## Fonts

The game's type ships as web fonts, bundled from Fontsource packages. Both are under the SIL Open
Font License 1.1.

| Font | Use | Version | License | Source |
|---|---|---|---|---|
| Cinzel (700) | Titles and headings | @fontsource/cinzel 5.3.1 | OFL-1.1 | https://github.com/NDISCOVER/Cinzel |
| Nunito (400, 700) | Interface and reading text | @fontsource/nunito 5.3.1 | OFL-1.1 | https://github.com/googlefonts/nunito |

All of BX's art is its own, drawn as SVG by code in `src/art/`; `art/manifest.json` lists every asset.

The rules content (classes, monsters, spells, items and tables) is Open Game Content: see
[LICENSE-OGL.md](LICENSE-OGL.md).
