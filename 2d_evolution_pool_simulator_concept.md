# 2D Evolution Pool Simulator — Concept

## Core fantasy

The game is a meditative artificial-life sandbox where the player watches strange aquatic organisms evolve over many generations.

The main pleasure is not “winning,” but seeing unexpected body plans emerge:

- drifting photosynthetic colonies
- awkward proto-fish that barely swim
- fast predators with specialized jaws
- armored grazing blobs
- spiky immobile reef-plants
- weird hybrid plant-animals
- failed evolutionary dead ends
- sudden ecosystem collapses and recoveries

The player is mostly an observer, but can intervene like a gentle scientist-god: copy creatures, save lineages, move organisms, delete problem creatures, edit DNA, build custom organisms, and alter the environment.

---

## Core Gameplay Loop

### Moment-to-moment loop

1. **Watch the pool**
   - Creatures swim, graze, hunt, mate, photosynthesize, grow, reproduce, and die.
   - The player can zoom in, follow individuals, or watch the whole ecosystem.

2. **Notice an interesting creature**
   - A predator with a surprisingly efficient tail.
   - A plant with a defensive shell.
   - A hybrid animal with photosynthetic panels.
   - A clumsy organism that somehow survives.

3. **Inspect it**
   - View body parts, energy balance, brain behavior, lineage, diet, age, mutations, and offspring count.
   - See what it can perceive: colors, vision range, food preference, danger response.

4. **Intervene optionally**
   - Copy/paste it elsewhere.
   - Save it to the creature archive.
   - Kill it if it is ruining the ecosystem.
   - Edit its body or genome.
   - Introduce a saved creature into a new pool.

5. **Change pressure**
   - Adjust light, temperature, season length, world size, currents, barriers, food availability, or mutation rate.
   - Watch the ecosystem adapt or collapse.

6. **Repeat**
   - The player’s curiosity drives the game.

This creates a loop of **observe → discover → inspect → preserve/edit/intervene → apply pressure → observe again**.

---

## Long-Term Engagement

Since there are no formal goals or unlocks, retention should come from discovery, collection, and emergent stories.

### 1. Creature archive

The player can save any creature design at any time.

Saved creatures should include:

- name
- screenshot/icon
- genome
- body plan
- lineage history
- generation number
- diet type
- environment where it evolved
- notes field written by the player

This turns the game into a living natural history museum.

### 2. Fossil record

The game should automatically record extinct species and major lineages.

Useful features:

- timeline of dominant species
- first appearance of major body parts
- extinction dates
- “last survivor” marker
- ancestor/descendant tree
- population graph over time
- cause-of-death statistics

This gives meaning to extinction without needing win/loss conditions.

### 3. Time controls

Essential for a passive sim.

Include:

- pause
- slow motion
- normal speed
- fast forward
- generation skip
- auto-pause on interesting events

Auto-pause triggers could include:

- new species detected
- extinction
- first carnivore appears
- first eye evolves
- first sexual reproduction
- first photosynthetic animal
- population crash
- creature reaches unusually high fitness
- new body part mutation appears

### 4. Soft achievements, not progression locks

Everything should be available from the start, but the game can still log discoveries.

Examples:

- First Predator
- First Eye
- First Sexual Species
- First Hybrid Autotroph-Animal
- First Mass Extinction
- Longest-Lived Lineage
- Most Efficient Swimmer
- Most Armored Creature
- Smallest Surviving Species
- Apex Predator Era

These are not goals. They are nature-documentary milestones.

### 5. Shareable ecosystems

Players should be able to export:

- individual creatures
- entire ecosystems
- saved pools
- fossil records
- challenge seeds
- time-lapse videos or GIFs

This is probably one of the strongest long-term features. A sim like this becomes much more engaging when players can say, “Look what evolved in my pool.”

---

## Creature System

### Creature categories

Instead of fixed creature classes, use energy strategy as a spectrum.

### Autotroph

Gets most energy from light. Usually immobile, but not required to stay that way forever.

Traits:

- leaves/photosynthetic panels
- light sensitivity
- defensive structures
- slow growth
- budding reproduction
- high vulnerability when young

### Herbivore

Gets most energy from eating autotroph tissue.

Traits:

- plant-specialized mouth
- digestion optimized for plant matter
- may evolve scraping, grazing, or piercing mouths
- often needs efficient movement and food detection

### Carnivore

Gets most energy from eating animal tissue.

Traits:

- animal-specialized mouth
- attack behavior
- chase behavior
- stronger jaws/spikes
- higher energy needs
- more risk/reward

### Omnivore

Can eat both.

Traits:

- flexible diet
- less efficient than specialists
- more resilient during ecosystem changes

### Mixotroph

Hybrid plant-animal.

Traits:

- photosynthetic parts plus movement
- slower but more self-sufficient
- may survive food scarcity
- vulnerable tradeoff: photosynthetic parts add drag and body cost

This should be one of the game’s signature emergent creature types.

---

## Body Design

Creatures should be made from connected articulated segments, not simple static tiles.

### Body principles

Each body part should matter physically.

Important body properties:

- mass
- drag
- buoyancy
- stiffness
- flexibility
- energy cost
- damage resistance
- connection strength
- surface area
- movement force
- photosynthetic area
- mouth direction
- eye direction
- reproductive position

The game should reward body plans that actually function. A creature with a badly placed mouth, too much drag, or asymmetrical muscles may fail even if it has good genes.

---

## Body Parts

### Structural parts

#### Bone / rigid segment

Purpose:

- gives shape
- anchors muscles
- protects organs
- increases mass
- reduces flexibility

Tradeoff:

- better structure, worse energy efficiency if overbuilt

#### Soft tissue

Purpose:

- cheap body mass
- flexible connection
- stores energy
- can be eaten easily

Tradeoff:

- efficient but vulnerable

#### Shell / armor

Purpose:

- resists bites
- protects core organs
- helps autotrophs survive grazing

Tradeoff:

- heavy
- high growth cost
- reduces mobility

---

### Movement parts

#### Muscle

Purpose:

- contracts between two connected segments
- creates swimming motion
- enables flapping, pulsing, crawling, twisting

Key genes:

- contraction strength
- contraction rhythm
- trigger behavior
- energy efficiency
- stiffness
- fatigue

Tradeoff:

- powerful muscles burn energy quickly

#### Fin / paddle

Purpose:

- converts body motion into thrust
- adds drag
- helps steering

Key genes:

- size
- angle
- flexibility
- stiffness
- surface area

Tradeoff:

- good for swimming, bad if oversized or poorly placed

---

### Feeding parts

#### Mouth

Purpose:

- bites, scrapes, filters, attacks, or grazes

Mouth types could emerge from parameters rather than fixed types:

- bite strength
- bite width
- bite speed
- plant digestion efficiency
- animal digestion efficiency
- armor penetration
- suction strength
- filter feeding efficiency

Placement should matter. A creature with a mouth on the wrong side may starve.

#### Digestive organ

Purpose:

- determines how efficiently food becomes usable energy

Possible specialization:

- plant tissue
- animal tissue
- mixed diet
- rotten/dead matter, if you later add detritus

Tradeoff:

- specialists are efficient but vulnerable to food scarcity

---

### Sensory parts

#### Eye

Purpose:

- detects light, colors, motion, food, predators, mates

Genes:

- vision range
- field of view
- color channels visible
- motion sensitivity
- eye direction
- energy cost

Creatures should not see everything by default. Vision should be expensive and limited.

Example evolved vision profiles:

- sees only brightness
- sees green autotroph tissue
- sees red danger coloration
- sees blue mating displays
- sees fast motion but not color
- sees nearby objects only

#### Chemosensor

Optional but useful.

Purpose:

- lets creatures sense food, mates, or danger without line of sight

This gives blind creatures a viable path.

---

### Defensive and offensive parts

#### Spike

Purpose:

- damages attackers
- discourages biting
- can be used as a weapon if mobile

Tradeoff:

- costly
- adds drag
- can make mating/contact harder

#### Hardened plate

Purpose:

- reduces bite damage

Tradeoff:

- heavy
- slower growth

#### Toxin gland

Could be added later.

Purpose:

- makes creature dangerous or unpleasant to eat

Tradeoff:

- energy cost
- may require warning colors to be useful

---

### Energy parts

#### Leaf / photosynthetic panel

Purpose:

- converts light into energy

Efficiency depends on:

- light level
- surface area
- angle/exposure
- shading by own body
- temperature
- day/night cycle
- season

Tradeoff:

- increases drag
- fragile
- requires exposure
- less useful in darkness or winter

#### Energy storage organ

Purpose:

- stores surplus energy

This helps creatures survive nights, winter, or food shortages.

Tradeoff:

- mass
- tempting food source
- slower movement

---

### Reproductive parts

#### Budding node

Allows asexual reproduction.

Traits:

- offspring size
- energy cost
- mutation rate
- budding frequency

#### Sexual organ

Allows sexual reproduction.

Traits:

- mate compatibility
- mate detection
- genetic mixing
- reproductive cost
- mating behavior

Creatures without sexual organs reproduce asexually only.

Sexual reproduction should be advantageous because it creates more genetic variety, but it should also be risky because finding a mate takes time and energy.

---

## DNA / Genome System

The DNA should define both body and behavior.

### Genome layers

#### 1. Body plan genes

Define:

- number of segments
- segment sizes
- part types
- joint positions
- symmetry
- mouth placement
- eye placement
- muscle placement
- reproductive organs
- photosynthetic parts
- armor/spikes

#### 2. Part parameter genes

Define each part’s stats.

Examples:

- spike sharpness
- muscle strength
- eye range
- mouth bite force
- shell hardness
- leaf efficiency
- fin flexibility

#### 3. Brain genes

Define behavior.

Examples:

- seek food when hungry
- seek mate when energy is high
- flee larger creatures
- avoid spikes
- chase smaller animals
- prefer bright areas
- prefer warm areas
- rest at night
- attack when desperate
- ignore danger when starving

#### 4. Metabolism genes

Define:

- base energy drain
- digestion efficiency
- temperature preference
- ideal light level
- growth speed
- reproductive threshold
- healing rate

#### 5. Appearance genes

Define:

- color
- pattern
- transparency
- glow, if you want stylized visuals
- mating display colors
- warning coloration

Color should matter if other creatures can evolve color vision.

---

## Mutation System

Mutations should be small but sometimes dramatic.

### Common mutations

- part size changes
- muscle strength changes
- color shifts
- eye range changes
- mouth efficiency changes
- behavior weight changes
- reproduction threshold changes

### Medium mutations

- new body segment
- lost body segment
- new eye
- new mouth
- new leaf panel
- new fin
- new spike
- changed joint angle
- changed symmetry

### Rare mutations

- new reproductive mode
- new diet specialization
- new sensory channel
- duplicated limb/segment chain
- major brain behavior rewiring
- autotroph-animal hybridization

Rare mutations create memorable moments.

---

## Brain / Behavior System

The brain should be simple enough to simulate hundreds of creatures, but rich enough to create emergent behavior.

A good prototype approach is a **weighted desire system** rather than a full neural network.

Each creature calculates competing urges:

- hunger
- fear
- mating drive
- light-seeking
- warmth-seeking
- rest
- aggression
- curiosity/random movement
- territory avoidance
- social attraction, if added later

Then the strongest urge controls behavior.

Example:

```text
If hunger is high:
    seek visible food
    if food is near mouth, bite
If fear is high:
    turn away from threat
    swim away
If energy is high and mate drive is high:
    seek compatible mate
If photosynthetic and light is low:
    move or grow toward light
```

For evolved behavior, the genome modifies the weights.

Example genes:

- hunger urgency
- fear sensitivity
- mate priority
- aggression
- food preference
- risk tolerance
- light preference
- ideal distance from others
- willingness to attack armored prey
- tendency to flee from spikes

This creates personality-like differences without requiring overly complex AI.

---

## Physics and Movement

For browser performance, do not attempt a true fluid simulation.

Use simplified aquatic physics:

- each body segment has mass, drag, and buoyancy
- joints connect segments
- muscles apply torque or contraction force
- fins/paddles convert lateral movement into thrust
- drag slows movement
- angular drag stabilizes rotation
- collisions allow biting, pushing, and bumping

The key is that movement should be physically meaningful but not scientifically exact.

### Swimming styles that could emerge

- eel-like undulation
- tail flapping
- jellyfish pulsing
- fin paddling
- awkward tumbling
- drifting photosynthetic rafts
- ambush predators that barely move
- armored slow grazers
- small darting scavengers

Movement efficiency should be one of the main evolutionary pressures.

---

## Energy Economy

Energy is the main universal resource.

Creatures gain energy from:

- photosynthesis
- eating autotroph tissue
- eating animal tissue
- eating dead matter, optional later
- stored reserves inherited at birth

Creatures spend energy on:

- movement
- brain/senses
- digestion
- maintaining body parts
- growing
- healing
- reproduction
- temperature stress
- attacking
- armor/shell maintenance

A creature dies if:

- energy reaches zero
- vital organ is destroyed
- it is eaten enough
- it exceeds age limit, if aging is included
- temperature is too far outside tolerance for too long

### Important balancing rule

Every body part should have a maintenance cost.

Otherwise evolution may simply produce giant overbuilt creatures with every useful part.

---

## Autotroph Design

Autotrophs should be viable and interesting, not just passive food.

They can evolve:

- leaf area
- branching shapes
- shells
- spikes
- tough stems
- fast budding
- energy storage bulbs
- warning colors
- seasonal dormancy
- temperature preference
- low-light tolerance
- symbiotic animal-like movement, if they cross into mixotroph territory

Pure autotrophs should usually be immobile, but they can still “compete” by:

- growing into light
- producing offspring in good spots
- resisting grazing
- reproducing quickly after damage
- making themselves costly to eat

---

## Reproduction

### Asexual reproduction

Pros:

- simple
- reliable
- no mate needed
- good for stable niches

Cons:

- slower adaptation
- less genetic variety
- vulnerable to sudden environmental change

Asexual reproduction could happen by:

- budding
- splitting
- releasing spores/larvae
- fragmenting when damaged

### Sexual reproduction

Pros:

- mixes traits
- faster adaptation
- creates more diversity
- supports mate choice and displays

Cons:

- requires mate-finding
- costs time and energy
- can fail if population is low

Sexual reproduction should require:

- compatible reproductive organs
- enough energy
- close physical contact
- behavior drive to seek mates

Optional: sexual species can still reproduce asexually in emergencies if they have both systems.

---

## Species Classification

The game should automatically classify species based on genetic and body-plan distance.

A practical approach:

A new species is created when a lineage differs enough from its parent species in several categories:

- body part count
- diet strategy
- movement style
- genome distance
- reproductive compatibility
- behavior profile
- visual appearance
- ecological niche

The game can generate names like:

- Broadleaf Drifter
- Spined Glass Grazer
- Redjaw Flicker
- Armored Sunbud
- Longfin Needleback
- Blue-Eyed Coilhunter

Species pages should show:

- first generation
- ancestor species
- current population
- peak population
- average size
- diet
- reproduction type
- notable mutations
- extinction status

---

## Environment

The world is a single closed pool, but it should still have variation.

### Core environmental variables

- light level
- day/night cycle
- season length
- temperature
- current strength
- world size
- mutation rate
- starting population
- carrying capacity
- background energy decay
- collision density

### Day/night

During the day:

- autotrophs gain energy
- visual hunting is easier
- activity may increase

At night:

- photosynthesis stops or weakens
- predators may have advantage if they evolved night vision
- energy storage becomes important
- some creatures may rest

### Seasons

Seasons can affect:

- average temperature
- light intensity
- day length
- photosynthesis rate
- reproduction timing
- survival pressure

Example:

- Spring: high reproduction, moderate light
- Summer: high light, high activity
- Autumn: declining light
- Winter: low light, cold stress, starvation risk

This creates periodic ecosystem pressure without needing complex resource systems.

---

## Player Tools

Since everything is available from the start, the tools should be powerful but optional.

### Observation tools

- follow creature
- inspect creature
- inspect species
- show food chains
- show vision cones
- show energy levels
- show body-part functions
- show movement forces
- show family tree
- show population graph
- show temperature/light map

### Intervention tools

- kill creature
- copy creature
- paste creature
- save creature
- import creature
- isolate creature
- edit creature
- create creature from scratch
- adjust environment
- change time speed

### Builder tools

The creature builder should allow:

- placing segments
- connecting joints
- adding muscles
- adding mouths
- adding eyes
- adding leaves
- adding spikes
- adding shells
- adding reproductive parts
- setting colors
- setting behavior weights
- testing swimming in a sandbox tank

The builder should show warnings like:

- “No mouth”
- “No energy source”
- “Cannot reproduce”
- “Too heavy to swim efficiently”
- “No sensory organs”
- “High energy drain”
- “Photosynthetic parts are shaded”
- “Mouth cannot reach food easily”

This makes custom creation less frustrating.

---

## UI Modes

### 1. Watch Mode

Default meditative view.

Minimal interface:

- time speed
- population count
- current season
- light/temp
- event feed
- selected creature info

### 2. Inspect Mode

For studying organisms.

Shows:

- body labels
- energy flow
- behavior state
- vision cones
- family tree
- species info

### 3. Ecosystem Mode

For viewing the whole pool.

Shows:

- species populations
- food web
- heat/light map
- predator/prey relationships
- extinction risk

### 4. Builder Mode

For making and editing creatures.

### 5. Archive Mode

For saved creatures, extinct species, and ecosystem history.

---

## Events and Emergent Stories

The game should generate a naturalist-style event log.

Examples:

- “A new species has emerged: Spined Green Drifter.”
- “Redjaw Flicker has gone extinct.”
- “A creature has evolved animal digestion for the first time.”
- “Blueleaf Swimmer population has increased 400%.”
- “Winter caused a major population crash.”
- “A new apex predator has appeared.”
- “A saved creature has successfully established a population.”
- “A lineage has survived 500 generations.”

This gives the player narrative without imposing objectives.

---

## Best MVP Version

For a hobby/browser prototype, the first version should be much smaller than the full vision.

### MVP creature parts

Start with:

- soft body segment
- rigid segment
- muscle
- mouth
- eye
- photosynthetic panel
- spike
- reproductive node

Skip shells, toxins, complex organs, and sexual reproduction at first if needed.

### MVP behaviors

Start with:

- seek food
- flee danger
- seek mate/reproduce
- seek light
- random wandering

### MVP environment

Start with:

- closed pool
- light gradient
- day/night cycle
- simple temperature
- adjustable mutation rate
- adjustable world size

### MVP player tools

Start with:

- pause/speed controls
- inspect creature
- save creature
- copy/paste creature
- kill creature
- basic creature builder
- population graph

### MVP evolution

Start with mutations to:

- body size
- part count
- part placement
- color
- mouth type
- eye range
- muscle strength
- behavior weights
- photosynthesis efficiency

This would already create interesting emergent behavior.

---

## Biggest Design Risks

### 1. Physics may overpower evolution

If swimming is too hard, most creatures may simply fail to move.

Solution: give early organisms forgiving movement physics and gradually let better designs outperform worse ones.

### 2. Ecosystems may collapse too often

Brutal selection is good, but constant total extinction is frustrating.

Solution: include auto-reseeding options:

- preserve dormant spores
- allow saved starter organisms
- let autotrophs slowly reappear
- optional “ecosystem rescue” toggle

### 3. Evolution may converge on boring optimal designs

If one strategy is too strong, all creatures may become similar.

Solution: maintain multiple niches:

- light zones
- temperature variation
- day/night pressure
- size-based predation
- armor vs speed tradeoffs
- plant vs animal digestion tradeoffs
- sexual vs asexual tradeoffs

### 4. Body builder could become overwhelming

Solution: make it visual and forgiving. The builder should test whether a creature can move, eat, and reproduce before release.

### 5. Simulation cost in browser

Hundreds of articulated creatures with physics and AI could get expensive.

Solution:

- cap active creatures
- use simple joints
- use approximate drag
- reduce simulation detail for offscreen creatures
- allow world-size and population-size sliders
- simplify brains to weighted behavior scores
- avoid true fluid simulation

---

## Final Evaluation

This is strongest as a **meditative artificial-life toy** rather than a traditional game.

The most compelling features are:

1. **Physical body evolution**  
   Creatures do not just have stats; their shape actually matters.

2. **Evolved perception and behavior**  
   Eyes, color vision, fear, hunger, mating, and risk tolerance create believable life.

3. **Hybrid plant-animal evolution**  
   This gives the sim its own identity.

4. **Creature archive and fossil record**  
   These turn passive observation into long-term attachment.

5. **Player intervention without forced objectives**  
   The player can nudge the ecosystem without turning it into a management game.

The best design direction is:

> A calm browser-based evolution sandbox where the player watches articulated aquatic organisms evolve bodies, senses, diets, and behaviors in a closed pool, occasionally saving, editing, copying, and reintroducing interesting lifeforms while environmental pressures shape the ecosystem over time.

For the prototype, prioritize **watchability, readable creatures, satisfying motion, and lineage history** over biological realism. The game will succeed if players can point at a weird creature and think: “I have no idea why that works, but somehow it does.”
