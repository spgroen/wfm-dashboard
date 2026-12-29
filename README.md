# Projectdashboard
Static, client-side workstream viewer. No project data is bundled.

Open the page and select one or more Markdown logbooks. Workstreams are derived from the heading and overview table. Imported content remains in the current browser tab (sessionStorage, if supported); reloads retain it in that tab. Closing the tab ends the session. Use Ingelezen gegevens wissen to clear it. No network request is made to obtain or send imported data. Browser extensions and other scripts on the same origin are not under this application's control.

## Format
A logbook begins with a title and sections: 1. Nu aan de beurt, 2. Roadmap, 3. Sessies, 4. Actuele opdrachten, 5. Geschiedenis, 6. Openstaande acties. The first section must contain an overview table and may include a second table of steps. Keep the existing Markdown format when adding workstreams.

## Host
Publish the contents of this folder using GitHub Pages from main / root. Do not commit project logbooks, data-filled offline HTML files, credentials, or internal design-system exports.

## Design
Uses the exported neutral light/slate dark palette, Inter typeface, spacing, status colours and component styling conventions of the supplied design tokens; custom project views compose these tokens without copying the complete component library. The included font is licensed under SIL OFL; see FONT-LICENSE.txt.
