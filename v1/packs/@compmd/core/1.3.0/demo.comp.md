Every document can name these: the processor's own components. Each example shows its source, then what it draws.

# box

A box around anything, with the common params: padding, a border, a background, its corners.

````compmd {render=both}
::: box {padding=m border=subtle border-radius=m background=subtle}
**The harbour walk** is closed from the lighthouse to the old quay until the end of May, while the wall is repaired.
::: /box
````

# row

Blocks side by side, wrapping when the column is narrow.

````compmd {render=both}
::: row {gap=m}
::: box {padding=s border=subtle}
**High tide** 06:12
::: /box
::: box {padding=s border=subtle}
**Low tide** 12:30
::: /box
::: box {padding=s border=subtle}
**High tide** 18:41
::: /box
::: /row
````

# stack

Blocks one under the other, with the same space between them.

````compmd {render=both}
::: stack {gap=s}
**Monday** The ferry runs every hour.

**Tuesday** No ferry: the boats are serviced.

**Wednesday** Every hour again, from seven.
::: /stack
````

# grid

As many columns as fit, each at least as wide as `min`.

````compmd {render=both}
::: grid {min=10rem gap=m}
::: box {padding=s border=subtle}
**Lisbon** 3.4 m
::: /box
::: box {padding=s border=subtle}
**Porto** 3.1 m
::: /box
::: box {padding=s border=subtle}
**Faro** 2.8 m
::: /box
::: box {padding=s border=subtle}
**Sines** 3.0 m
::: /box
::: /grid
````

# if

A part shown when its condition holds; change the input and it follows.

````compmd {render=both}
---
md:
  inputs:
    stormy: boolean = true
---

:: toggle-input[Storm warning: on] {bind=stormy}

::: if {when=(md.input.stormy)}
**The ferry stays in port today.**
::: /if
````

# each

A part repeated for each item of a list.

````compmd {render=both}
---
md:
  data:
    - from: ./data/ports.yaml
      as: ports
---

::: each {in=(md.data.ports) as=port}
- **{{port.name}}**, high tide at {{port.tide}}
::: /each
````

# value

Text computed from data and inputs, its fallback in `[…]`.

````compmd {render=both}
---
md:
  inputs:
    nights: number = 3
---

:: number-input[Nights: 3] {bind=nights}

The harbour inn, at 80 € a night, comes to :value[240]{of=(md.input.nights * 80)} €.
````

# text-input

The reader types a word or a line.

````compmd {render=both}
---
md:
  inputs:
    name: string = "Ana"
---

:: text-input[Your name: Ana] {bind=name}

Welcome aboard, {{md.input.name}}.
````

# number-input

The reader types a number.

````compmd {render=both}
---
md:
  inputs:
    seats: number = 2
---

:: number-input[Seats: 2] {bind=seats}

{{md.input.seats}} seats on the morning ferry.
````

# date-input

The reader picks a day.

````compmd {render=both}
---
md:
  inputs:
    sailing: date = "2026-06-12"
---

:: date-input[Sailing: 2026-06-12] {bind=sailing}

The boat leaves on {{md.input.sailing}}.
````

# select-input

The reader picks one of a few words.

````compmd {render=both}
---
md:
  inputs:
    cabin: inside | window | deck = window
---

:: select-input[Cabin: window] {bind=cabin}

A {{md.input.cabin}} cabin, then.
````

# toggle-input

The reader ticks a box.

````compmd {render=both}
---
md:
  inputs:
    bikes: boolean = false
---

:: toggle-input[Bikes on board: no] {bind=bikes}

::: if {when=(md.input.bikes)}
Bikes travel in the hold, free.
::: /if
````
