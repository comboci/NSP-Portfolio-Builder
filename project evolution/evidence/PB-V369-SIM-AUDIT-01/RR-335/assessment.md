# RR-335: concise accessible names in the shared Page Number dialog

V408 accessible query with the exact six adjacent labels matched 0/6. The legacy wrapper used all descendant text as its fallback field title, including every select option. A real Chromium dialog supplied those combined names.

V409 explicitly sets aria-label from each authored field label inside this dialog, without a generic bridge or focus-trap change. All six exact role/name queries now match once; the exact named comboboxes support keyboard selection of Persian digits and top-left position. In the normal visible Save path the response was 200, exact settings persisted in SQLite. Independent positions and Persian glyphs agreed on each of five pages after adding/reordering; reload preserved the definition and rendered number; Cancel did not save. No production/Office/IIS operations. This does not close the independent modal focus trapping task RR-384.
