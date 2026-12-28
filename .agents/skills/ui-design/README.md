# ui-design package

Reusable, project-neutral UI design workflow. Version: see [CHANGELOG](CHANGELOG.md).

| Path | Content |
| --- | --- |
| [SKILL.md](SKILL.md) | The workflow agents follow |
| [references/](references/) | Shared contracts: [project profile](references/project-profile.md), [design system](references/design-system.md) |
| [assets/prototyping/](assets/prototyping/) | Review panel runtime (`prototype-review.js`/`.css`), sample `design-notes.js`, `example.html` |
| [assets/design-system/](assets/design-system/) | Design-system starter |
| [assets/interaction-engine/](assets/interaction-engine/) | Optional local Alpine.js with license and provenance |
| [assets/icons/](assets/icons/) | Local Lucide icons for prototype views and review tooling, with license, provenance and usage guidance |

## Using it in a project

1. Install the complete folder directly in the agent's skill directory, or mount it
   as a shared folder (submodule, subtree or plain folder). Keep project details
   in the project profile, not in this package.
2. Direct installations need no pointer skill. For a shared installation, add a
   pointer in the agent's skill directory with this skill's front matter and
   links to [SKILL.md](SKILL.md) and the project profile.
3. Create the project profile in project docs from the [contract](references/project-profile.md)
   and link it from `AGENTS.md`.
4. Load `assets/icons/lucide.min.js` before `assets/prototyping/prototype-review.js` on each
   prototype page. The shared review panel and prototype views use this local Lucide bundle;
   see its [usage and accessibility guidance](assets/icons/README.md).
5. Prototypes load `assets/prototyping/prototype-review.{js,css}` from this folder by relative
   path, so an update reaches all prototypes at once.

## Updating

Change the package in one place, add a [CHANGELOG](CHANGELOG.md) entry (semantic version; breaking
changes to the runtime API, page conventions or profile contract bump the major version), and
follow its migration notes in each consuming project.
