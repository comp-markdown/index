The components a sandbox ships, which the processor builds in: a host lists them for every document unless it turns them off. Each example shows its source, then what it draws.

# tabs

Install Harbour Kit with the package manager you use. Pick one, and the commands below follow: both groups are bound to the same input.

````compmd {render=both}
---
md:
  inputs:
    pm: string = npm
---

::: tabs {selected=pm}
::: tab {label=npm}
```sh
npm install @harbour/kit
```
::: /tab
::: tab {label=pnpm}
```sh
pnpm add @harbour/kit
```
::: /tab
::: tab {label=yarn}
```sh
yarn add @harbour/kit
```
::: /tab
::: /tabs

Then draw your first chart:

::: tabs {selected=pm}
::: tab {label=npm}
```sh
npx harbour chart --port Lisbon
```
::: /tab
::: tab {label=pnpm}
```sh
pnpm dlx harbour chart --port Lisbon
```
::: /tab
::: tab {label=yarn}
```sh
yarn dlx harbour chart --port Lisbon
```
::: /tab
::: /tabs
````

# tab

One tab of a `tabs`, its `label` on its button. A group needn't be bound: this one remembers the reader's choice by itself, and on paper prints all its tabs.

````compmd {render=both}
::: tabs
::: tab {label="Tide table"}
| Time  | Height |
|-------|--------|
| 06:12 | 3.4 m  |
| 12:30 | 0.9 m  |
| 18:41 | 3.2 m  |
::: /tab
::: tab {label=Forecast}
Wind and swell for the next three days, from the port's own station.
::: /tab
::: /tabs
````

# foldable

Each answer folds away under its question. The browser's find in page unfolds the one it matches, and on paper they all print open.

````compmd {render=both}
::: foldable {summary="The chart is blank"}
Harbour Kit draws only the ports it has soundings for. Run `harbour ports` to list them, and check the name's spelling: `--port Lisboa` finds nothing, `--port Lisbon` does.
::: /foldable

::: foldable {summary="The tide times are an hour off" open=true}
The table is in the port's own time zone, summer time included. Give `--zone` to show it in yours:

```sh
harbour tides --port Lisbon --zone Europe/London
```
::: /foldable
````

# steps

An ordered list in `steps` is drawn as steps. Without the component, it is the same numbered list.

````compmd {render=both}
::: steps
1. **Name your port** in `harbour.json`, by the name its harbour master uses.
2. **Fetch its soundings** once; they are kept with your site.
3. **Draw its chart** on any page, with `:: harbour-chart`.
::: /steps
````
