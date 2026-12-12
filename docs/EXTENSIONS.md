# Checklist extensions

Extension Manager supports version 1 declarative checklists. Download an example in the app or open `extensions/field-notes.json` in the archive. Give each extension a unique `ext-` ID, a display name and its text items. Keep the permissions list to `["own-storage"]`. The app shows the permission before saving the manifest. The checklist then appears in the Personal life collection. Items and titles are rendered as text and cannot contain executable markup.

Import the same ID to update its title or list. Existing marked positions are kept, so append new entries if you want to preserve their meaning. Removing an extension removes its saved checkmarks. To bundle your own studio with the source distribution, extend the shared registry and implement an ES module that exports `mount(root, context)`. Bundled code is trusted source, with a different trust model from imported checklists.
