# Ridgeworks

Ridgeworks is a cooperative physics sandbox where children build a society with friends. Read [the educational vision](VISION.md) for the classroom goals, design choices and long-term human roles.

Three.js and Cannon ES.

### Send a crew to an ore island

Build on an ore island to claim it. Once your tribe has a sailing raft, open **B → Plan an outpost**. The leader or deputy can rotate the layout and choose machines. The default wind generator, tower and drill cost 13 wood, 10 iron and 7 copper. Watch the power estimate as you rotate. Wind, tides and waves depend on location and feed the shared grid.

Helpers, builders and robots sail from their current island and work through the queue. Keep people fed and resolve strikes. Cancel remaining work to reclaim materials for unfinished machines. Open **Cargo routes** to bring the ore home. A cargo sailboat costs another six wood.

![Ridgeworks pier](evidence/pier.jpg)

```sh
npm ci
npm run build
npm start
```

[http://127.0.0.1:8946/](http://127.0.0.1:8946/)

## Profiles

The build produces a self-contained browser payload in play/index.html. The campaign uses the Node server for simulation, multiplayer and state. Opening the HTML file alone loads the offline orbital workshop.

The private profile starts on the pier facing your orange motorboat. Press F to board, W for throttle, A or D to steer and V for an overhead view. Release the throttle and slow below 3 m/s before stepping out with F. The crew has a rocket, an aircraft, three robots, ten workers, a garden, a pier, and wood, iron, copper and titanium production. Press O to walk to the rocket. Once seated, press Space to launch. The private profile binds to loopback only. The shared campaign starts players asleep on a beach with no buildings or tools.

Use Node 22 or newer. For a fresh source checkout, npm ci and npm run build produce the browser bundle. npm start selects the private midgame on port 8946. npm run shared selects the primitive campaign on port 8945. Neither command opens a window. Each profile writes a different save in the host working directory. Keep the two profiles on separate origins.

## Join a crew

On shared islands, choose a beach and wake up. Each crew shows how many players are awake and whether they have a building project. The first player awake leads until an election or departure. Sleepers have no vote.

Press Tab and choose **Invite**. The link selects your crew for a new arrival. Friends can choose a different beach before waking. Returning builders keep their crew. To switch deliberately, use the island council in Tab. The link includes only the game origin and crew number.

A local link works on the host computer. On a trusted 192.168.x.x classroom network, use `RIDGE_BIND=lan npm run shared` and open the printed address. Use a separate browser profile per student. Anyone who can reach that server can join. Reserve public hosting for a dedicated HTTPS origin.

Run `RIDGE_CLASS=1 npm run test:boarding` to check two independent browser profiles on a disposable campaign.

## Ore voyages

Open **Ore voyages** in Craft (R) or Cargo (U). Pick a colored port on the chart or select its name. The dotted line shows straight-line distance. On foot, mark the destination for later. The navigator can suggest a destination to the pilot. At the helm, choose **Sail to** to start navigation. T shows the course around islands and steering takes control back.

The chart recommends one source for each mineral from your tribe’s home. It prefers a working port of your own, then treaty access, then an unclaimed island. A staffed wharf counts only crates the rover has delivered above the route reserve. Other tribes can change access while you travel. Check the chart again if a treaty changes.

A first expedition can visit copper, titanium and crystal in one trip. Save nine wood for three campfires. Watch for monsters, land with F and build on each unclaimed island. After returning, build a shelter and farm. Keep one worker farming while others bring back ore and build your project. Use **Plan Rocket** and **Automate project** in Craft to set that goal.

## From sailing to computing

Open Craft with R. The elected leader can choose a tribe project, and everyone can see the shared stock against the cost of the remaining steps. Choosing Rocket on a new beach includes the raft, workshop, plane and rocket. The motorboat is optional. Iron totals include what you need for steel, and fuel can be coal or charcoal. A paid construction order counts once. The plan reserves nothing, so you can take a detour and see how it changes the remaining costs.

Choose Find to turn on the optional resource guide. It points to an available deposit for the next step. Click the deposit when close. Press I to hide the guide. The project stays with the tribe when leadership changes.

To automate a project, choose its goal in R and select Automate project as leader. Fish with Q and wake a helper, or use robots. The crew gathers the materials for the next step, carries supplies back to camp, forges steel and constructs each prerequisite. The project board reports missing access and food. An ore expedition needs a raft and either your own outpost or a treaty with the island owner. Loaded cargo boats count toward expected deliveries. Workers can only spend cargo once it arrives. Stop automatic work to release them back to regular duties. Paid jobs and loaded trips still finish. Changing the goal also stops the order.

Try the first iron run. Gather 15 wood. Build a raft for eight, save three for a campfire and keep four for the motorboat. Use T to chart an iron island and P to sail there. The helm switches to oars for turns, docking and headwinds. Press F to step ashore and build the campfire to claim an unowned island. Board again, drop anchor with J and open U. Load three crates on each side. Sail home, unload all six iron and craft the motorboat. Run `RIDGE_SCENARIO=islands node host.mjs --test --voyage` to play this sequence from all eight beaches.

On a new beach, click driftwood or a palm. Eight wood makes the first sailing raft. Look for it off your home beach. Click a parked vehicle or choose one in Vehicles to walk to its seat. WASD cancels the walk. You can also board with F within 3.8 m, or 5.5 m for a plane. Each craft has one seat. Parked craft stay where you left them. A crew can build five of each kind. Aircraft must land before a normal exit. Look for alternating northbound and southbound wind corridors on the chart. Wind and underwater currents vary by location. Near an owned shoreline, build a tidal rotor or a wave buoy in Tools → Marine power. Outpost owners can use B to commission a cargo sailboat. It carries up to eight ore home per trip.

Catch fish with Q, wake a helper in B and switch construction to the crew. They gather wood, carry it back, and build at marked sites. Shift-click assigns a deposit. R also lets the crew craft a vessel. Workers need food. Robots can work without meals. The tribe shares materials, project costs, generators and machines.

Click dark rocks for coal, white rocks for quartz and colored deposits for island ore. A blast furnace turns iron and carbon fuel into steel. The plane uses two steel and the rocket uses four. B → Rock to CPU shows a simplified six-station chain and the missing input at a stalled machine. A CPU, a board and a steel frame make a programmable robot. Your private start already has a chip line, four extra wave generators and three trading routes. Older private saves receive the new equipment once when loaded.

In **B → Rock to CPU**, a leader with a workshop can choose a minimum stock level. Workers collect missing quartz and coal at home and can sail to a claimed or allied copper island. Construction and marked deposits take precedence. An automated tribe project pauses targeted chip production until the project finishes. Existing machines still need power and obey their own circuit rules. Automatic steel and board production leaves the coal and copper needed for CPUs unless a tribe project is automated. Manual crafting still spends shared material.

Try **Keep 6** on an empty line. It needs two quartz, one coal, two copper and 21 units of energy across several turns. One ingot gives three wafers. Two wafers yield eight dies. Six dies become six CPUs, leaving two dies and one wafer. Use one CPU to build a robot and the packaging station runs one whole batch, giving seven CPUs in stock. **Continuous** removes the target and stops automatic collection for the chip line. To replay the exercise in a disposable midgame, run `RIDGE_CHIPS=1 npm run test:boarding`.

Leaf tunics stay on through the space age. Look for moving white ribbons over the sea to find steady wind. Click iron for usable metal. R forges steel instantly and opens the six hand-processing steps from quartz to CPU. Automated plants do the same work in batches. U lifts a nearby land machine overhead and places it on another clear site. The machine pauses while carried.

Press Y aboard a motorboat or raft for an optional buoy run. Reach the first pair of flags and circle the home island clockwise. Y cancels. The best time for each boat class is stored in this browser.

Island controls send four bytes when keys or heading change. Unchanged input refreshes every 200 ms and expires on the host after 600 ms without updates. Older clients can still send text commands.

Private island movement and AI target 240 Hz. The workshop and shared island simulation run at 120 Hz. Nearby movement targets 120 updates per second in the private world and 60 in a shared world. Worker, cargo vessel and monster positions travel with player movement. Settlement updates run at 10 Hz. The camera and player vehicles sample the same two-tick buffer, including wrapped headings. When an update arrives late, the view can continue recent motion for up to 50 ms before holding position. This affects the display only. Slow connections and overloaded hosts can deliver fewer updates.

### Sailing together

A sailing raft or motorboat seats two people from the same tribe. Press F to pilot. A crewmate standing beside the slow boat can press K or click **Ride with …** to join as navigator. The navigator adds 65 kg to the load. Try the same turn with and without a passenger.

The navigator can fish with Q and suggest an island by pressing T and clicking the chart. The pilot presses K to mark the suggestion and P to engage autopilot. Both players can look around independently and use V to change views. Slow below 3 m/s and press F to step out. When the pilot steps out or disconnects, the navigator takes the helm. Working cargo and trade rafts have no passenger seat.

### Carry ore by hand

Board a sailing raft or motorboat and choose **U · Cargo**. Select a claimed ore island to sail there. For the first trip in Midgame, choose iron #8. The boat anchors near the shore. Inside 10 m, use **Load iron** on either side. Each rack starts with four 24 kg crate slots. Each raft float adds one slot on its side. Load from wharf stock above the reserve first. If a rover is stationed here, wait for it to restock the wharf. Otherwise you can collect loose ore.

Try filling port first. Watch the hull lean, then shift two crates to starboard. You can mix ores by sailing to a second island. A navigator can handle crates while anchored and suggest the next stop. Only the pilot steers. Choose **Home** and **Unload to stockpile** to release the cargo for crafting.

A parked boat keeps its crates across restarts. Unload before using a raft for trade. Factory sensors count ore on parked and crewed boats. Automatic routes count crewed loads toward replenishment targets and resume shipping when a loaded boat is parked.

### Raft workshop

Use **Vehicles → Sailing raft** to walk to a free raft. Once aboard, open **Raft workshop** and drop anchor. Fit any combination of the parts below from the tribe's wood stock. Salvaging returns the timber. Press Esc and J to weigh anchor. Use V to see the rig.

| Part | Wood | Mass | What to try |
| --- | ---: | ---: | --- |
| Wing sail | 3 | 20 kg | Run with a wind ribbon, then turn across it to feel the extra heel. |
| Centerboard | 2 | 32 kg | Compare sideways slip in a crosswind. Allow extra depth near the beach. |
| Long rudder | 2 | 12 kg | Compare turning circles at speed. A bigger blade adds drag. |
| Corner float | 2 each | 12 kg each | Add a crate slot and lift one corner. The first float on a side adds a 68 cm rail. |

The four mounts and three sail and steering options give 128 layouts. Hover over a mount or focus it with the keyboard to preview the steady waterline, width and lean. Try one port float, then add the opposite stern float. Compare the deck angle before and after loading. The simulation samples the waves beneath each float and accounts for its leverage on the hull. Wind and waves can make the live deck angle differ from the calm-water estimate.

With every float fitted, the raft is 4.08 m wide and carries twelve crates. Leave clearance beside piers. Move the outer crates off a side before removing its floats.

Use **Crew blueprints → Test cargo** to load virtual 24 kg crates into either rack. The diagram shows float positions from above and the waterline from behind. Try loading six crates on the port side of a four-float raft, then move three to starboard. The lean changes while the cargo mass stays the same. The preview uses the sailing model in calm water without passengers or ballast. The experiment spends no timber or cargo.

**Save raft blueprint** records the sail, centerboard, rudder and each float position while anchored. Open **Vehicles → Crew blueprints** from land to see your team's designs. The elected leader can order copies up to the five-raft limit. A helper or robot gathers missing timber and builds each empty raft at home, after any active tribe project. Each costs eight wood plus its fitted parts. Stopping returns timber from unfinished construction. A blocked launch stops the batch and returns the last payment. Completed boats stay afloat.

The rig stays with the raft when the pilot changes or the tribe sends it on a trade voyage. Automated cargo routes use a separate fleet.

Boarding your own parked boat within 10 metres of the island's shoreline keeps it moored while you load up or invite a navigator. Press W or S to cast off. Engaging autopilot, cruise or drift also releases the line. Press J to switch to an anchor. Throttle alone cannot raise a manually dropped anchor.

In first person the camera follows your seat as waves and cargo tilt the deck. Drag to look around, press Z to face the bow, and use V to switch to the overhead view. A striped windsock on the raft streams with the air passing the deck. Compare it with the gold wind arrow at anchor, then sail across the wind and see how your own motion changes the angle. Crew members can watch the wheel or fitted rudder turn. On the motorboat the left dial shows speed in 5 m/s steps and the orange tip on the right points north.

Boats carry momentum. A heavy motorboat pushes a lighter raft farther than the raft pushes it. Hits near the bow or stern also turn a boat. The helm shows total mass, speed and heading. Its gold arrow points where the wind blows and the blue arrow follows the current, both relative to the bow. After a hit, Δv shows the change in velocity and the second reading shows the change in turn rate. Parked and anchored hulls hold their positions. Steer clear of piers and shallow water, especially with ballast. Stop alongside the pier and press F to step onto the deck.

Press T and click a colored island on the chart. Board a boat and press P to follow the route. The helm steers toward offshore water, then drops anchor. Manual steering cancels autopilot. J drops or raises the anchor. If the way is blocked, the helm stops after five seconds without progress. The chart displays the planned course in yellow.

## Controls

| Input | Campaign |
|---|---|
| WASD, Shift | Move and sprint. Shift climbs in a plane |
| Pointer motion, two-finger scroll, arrows | Look around |
| Escape, L | Release and regain mouse look |
| Click, E | Gather the targeted resource or gather nearby with E |
| R, B, X | Craft, build, use expedition tools |
| F, C, O | Board a nearby vehicle or step out, descend in plane, launch rocket |
| Q, N, Space | Fish, eat, throw a stone or spear |
| V, G, Tab, M, I | Change view, fullscreen, tribe, scenarios, optional hints |

In Scenarios choose Trail rover for a separate saved suspension experiment. Use the arrows to drive and drag to orbit. Enter returns to the editor. Put a Weight on top of the Core, press Enter again and compare the compression reading. M opens the design library to restore the original rover.

In the suspension lab, open M to try the Scout, Trail, six-wheel or eight-wheel chassis. K saves the current design to a blueprint slot. Choose Islands, then Vehicles, to build the lab design or any compatible slot on an island your crew owns. Research Workshop first. The stock Trail costs 8 wood and 6 iron. The menu prices each design by its parts.

Build one connected frame with a Core, Hull, Glass or Weight. Fit two to four pairs of level wheels facing outwards, leaving at least one empty wheel position between axles. Set wheels to Forward ↑ with T and reverse the West wheels with X. Mount wheels directly on the frame or on separate axle blocks below downward guided Springs. Keep suspended blocks free from side welds. The campaign accepts up to 96 parts in a 7 × 9 footprint, six blocks tall. Try the Switchback in M. G switches the motors in the lab. Q switches them on the island. Use B in the lab to wire switches, clocks, sensors or logic gates to wheels. Each gate or wheel reads up to eight signals from the previous 20 Hz circuit step. Power enables the driver or controller to turn those wheels. Disable one side to experiment with steering under load.

Choose Reaper in the lab’s M menu or build it directly under Vehicles. Press Q on the island to spin its front drum. Approach timber or ore slowly and keep the drum touching the deposit for half a second at full speed. Breaking contact resets progress. The drum shares the usual load limit, deposit cooldown, treaty and levy rules. Park to stop it. With automatic hauling, the controller lines up the drum and waits for power before cutting.

To design a drum, point one Motor East or West one block above wheel height, at least two rows ahead of the front axle. Attach a straight row of Hull, Glass or Weight blocks to the output. Keep the rows above, below, in front and behind the drum clear. Heavier drums take longer to spin up and push back against the chassis. Use Always, Switch or a wired signal for motor power. Try reversing the motor with X. Each shaft tracks its own speed, inertia and cutting progress. Build Twinfin for two counter-rotating cutters. Q powers both through a Switch. In the lab, wire one to a Clock or Sensor to experiment with independent drives. Each additional motor costs three iron plus its frame materials. Both cutters share the cargo bay.

Choose **Tipper** in the lab or Vehicles. With a lowered bed, E or a click picks up the nearest timber or ore. The standard truck carries 36 units in place of the Trail's 24. Slow below 2 m/s within 5 m of camp. Q raises the bed to spill the load at 45° above level. Q again lowers it. The 60° stop limits travel. At an outpost, the wharf holds the shipment until a boat arrives. The automatic controller raises and lowers a Switch-controlled bed. A wired motor follows your circuit instead.

**Combine** pairs two powered cutters with a tipping bed. Choose it in the Trail lab with M. G enables cutting. Shift+G raises the bed. A NOT gate and an AND gate switch both cutters off during tipping. Try disconnecting a wire and compare the result. To build another two-input machine, select Switch and press T to change between the primary and auxiliary inputs before placing each block. B wires them to motors, wheels and gates.

In Vehicles, build the Combine or your edited Trail design. Q toggles the primary switch and J the auxiliary while driving. On the Combine, turn on Q to cut on contact and use J to unload at the depot. For automated hauling, park with the cutters enabled and install the controller. The controller drives the auxiliary signal at the depot. The raised bed cannot receive new cargo.

To make your own, face a Motor and a Hinge inward across one block above the rear axle. Mount them at least two blocks above wheel level. Set the motor to Switch or wire it. Reverse an east-facing motor with X. Extend the center block forward into a strip two to five blocks long. Leave the underside, sides and space above the bed clear. Test travel with G in the lab. Compare the payload rating before and after moving a Weight towards the front. The rating accounts for available torque, bed length, axle count and the mass of the bed itself. The island solver models a geared hinge, shifting load and chassis reaction. The workshop uses rigid bodies and paired hinge constraints.

Island sensors sample three metres ahead of their mounting point for structures, vehicles or water. Down checks for ground, up sees open sky. Lab sensors detect nearby moving parts and enemies. Switches retain their setting when parked. Clocks and gate memory restart when the host restarts.

Use WASD to drive. Each wheel adds six cargo spaces. Hold E or click a deposit within 4.5 m to load up to 12 units per visit. Slow below 2 m/s within 5 m of camp to unload. F parks the rover with its cargo for another driver. Brake before a tight bend. Driving and cornering share the tyres’ grip, and a tall stack of blocks or a full roof rack increases body roll. Spinning in the air leaves your jump trajectory intact. The server samples terrain at each wheel and uses the mass distribution, spring settings, wheelbase and load to calculate motion. The workshop retains the full rigid-body assembly for local experiments.

For automatic hauling, park with F and open Vehicles. Install a controller using 1 CPU and 1 circuit board from your crew. The green beacon marks an active rover. Six- and eight-wheel haulers visit multiple reachable deposits before returning to camp. It finds a reachable deposit on its island, loads up to 12 units per visit and drives to camp. Other crew members can pause or resume it in Vehicles. Boarding takes over immediately and keeps any cargo. The controller survives a restart. Roads and mine access matter, and an exhausted island needs time to replenish.

In Build → Cargo routes, a standard boat takes 1, 4 or 8 crates per trip and loads two crates per second. Crane routes also offer 16, with loading speed set by wind and weight. It leaves early if the wharf runs out. Pause to hold a boat in place. Map marks the island as your destination. Compare the last automated round trip in crates per minute across different load sizes. The timer includes loading and waiting for stock, excludes pauses and skips trips interrupted by a driver or ferry booking. Taking the helm during loading ends that pickup and keeps the cargo on board. Every crate adds 24 kg. Cargo and rover mass increase draft and collision momentum, so leave room at shallow beaches. Supplies count towards construction only after arrival at home.

To ship a rover, open Build → Cargo routes. A crew can charter one sailboat per claimed ore island for six wood. Park the empty rover within 9 m of camp, pause hauling, and choose Ship rover in Vehicles. The boat finishes any ore delivery, collects the rover and sails more slowly under its weight. A fitted controller starts at the outpost. Cancel before loading or recall the rover at sea. If the landing is blocked, clear space near camp and resume the route.

### Mining outposts

Stand on a claimed ore island and build a **Power drill** in Structures. A drill spends two power to put one crate at the local wharf every six seconds. A **Charging dock** spends two power to add up to one crate per robot. Both stop at 32 crates and resume after pickup. The home island still sends wood straight into camp storage.

Open **Build → Cargo routes** to see the last batch, available cargo and any stoppage. Send a six-wood sailboat or collect crates yourself with **U**. Even a paused mine makes boats wait for supplies. The ore goes into your home inventory only after unloading.

Bring any rover home before giving an ally an outpost. Cession hands over wharf crates and any suspended crane load. Boats keep the crates already aboard. Your mining machines stop when you lose the claim.

A monster within 14 metres stops the affected machine. Draw it away with bait, defend the mine with a powered tower, or have the leader spend five meals on **Sanctuary**. For 45 seconds creatures ignore your people and mines, and your towers stand down. The **Mines under threat** sensor counts affected islands at the start of the last production turn. Try a tower rule with Mines under threat ≥ 1 AND Ore at wharves < 32 to conserve power when storage is full. A tower only fires at a creature within 30 metres and needs one power per shot.

On an ore island with a rover, the boat waits for rover or mine deliveries at the wharf. The route panel shows ore ashore and aboard. Each standard boat carries up to eight units back to the home inventory. Camp-to-boat loading is automatic. Hand gathering and worker assignments retain their existing delivery rules.

### Factory controls

Open Build → Factory controls after researching Workshop. Everyone can preview sensor values. The elected leader can save one rule for each machine type across the crew's islands. Machines check it in production order every six seconds, so two furnaces will see different stock levels if the first burns a batch. A rule grants permission to run. Materials, power and manual pauses still apply.

To keep six iron available for boats, select Blast furnace. Set A to steel below 12, B to iron at least 7 and choose AND. When iron falls to six, the next furnace waits. Clear rule restores normal operation.

OR allows either signal. XOR requires exactly one. Latch starts on A and stops on B, with B taking priority. Try A below four steel and B at least twelve steel. The furnace stays on between these limits until it reaches twelve. The latch survives restarts and resets when you edit the rule. The battery sensor reads stored power before the production turn. Ashore, aboard and on hook sum cargo across the crew's sailing routes.

### Send raft drawings with cargo

Open **Vehicles → Crew blueprints → Trade this design** or choose a saved design under **Send a copy** in Trade by sail. The receiving leader can attach one of their own drawings when accepting. Both tribes keep the original. A copy arrives with the first shipment in its direction. A recall before the exchange returns both drawings to their owners. Breaking the treaty after the exchange leaves the return cargo and its drawing on the way home.

In the private midgame, Tide’s woodcutters gather 28 wood, reserve 12 and build a four-float raft with the other 16. After launch, offer ore for wood to receive a copy of their 12-crate raft design with the first payment. Your own builders need sailing knowledge, timber and a berth to launch a copy.

### Barter by sea

Open **Tab → Trade by sail** or **Build → Cargo routes → Trade by sail**. Agree on a treaty and leave a sailing raft near your home beach. The elected leader offers one, three or five voyages of up to eight goods each way on a standard raft or twelve with all four floats. A single empty raft at home must fit both legs. The crew checks capacity again before reserving any goods on every departure. Choose wood, iron, copper, titanium or crystal. Another player leads the receiving crew and can accept or decline. In private midgame an untouched Tide beach starts with woodcutters and a farmer. They can trade up to three wood for two ore from their actual harvest. Joining Tide transfers control to the player.

Each trip reserves both lots. The raft sails with the exports while payment waits ashore. The partner gets the goods on arrival. The raft brings payment home and becomes available again. A mint dot marks a nearby trading raft on the T chart. If a crew uses the raft or spends the stock before the next departure, the agreement waits.

Either leader can stop the agreement. Before exchange, the partner gets their reserved goods back and the boat returns with its original load. After exchange, the boat finishes delivering payment. An embargo or a broken treaty has the same effect. Tools → Diplomacy → Automate barter proposes five shipments of two wood for one iron.

### Replenishment by sail

After Workshop research the elected leader can set limits per boat in Build → Cargo routes. For example, set the iron route to 32 at home and keep 4 ashore. Ships count iron on other boats and hooks before loading. They sail with partial loads when needed and resume when the furnace uses iron. A zero target allows continuous shipping. A zero reserve releases every crate.

The reserve protects stored crates on that wharf. An unstaffed boat can still collect loose ore from the island. A staffed boat waits for the rover or mine to bring more. Loaded cargo always finishes its trip, so other deliveries or a lower target can temporarily push the stock above target. Manual steering, pauses and rover ferries take priority.

### Wind cranes on sailing routes

After Workshop research, open Build → Cargo routes. Six wood and two steel install a wind crane at a claimed ore island and reinforce that route's boat for sixteen units. The crane takes wharf stock first. A stationed rover supplies the wharf. Without one, the crew can collect from the deposit. Wind and suspended mass set the winch speed. Try four versus sixteen per trip and compare the last trip's deliveries per minute. Watch opens a camera at a nearby crane. Escape returns to the player.

The standard rig moves four units per swing. For a custom rig, choose Crane in the suspension lab, replace the powered hinges and save a slot with K. Keep the frame, hinge axes, switch connections and weight. The base accepts 60°, 90° or 120° travel. Lift angles of 30°, 60° and 90° handle two, four and six units. Select the saved blueprint on an unmodified route. Run `node scenarios/maritime.mjs` for a five-trip classroom comparison on one wind corridor. Compare time to first delivery with total throughput. The campaign uses a simplified winch cycle with these settings. The workshop simulates the individual rigid bodies.

A Spring points toward the moving block. With Spring selected, press T to choose Free for an unguided spring or Soft, Trail, Heavy or Industrial for a sliding shock. The Combine uses Industrial springs to support both shafts and the bed. Compare the compression readout while swapping springs or moving ballast. Guided springs have 42 cm of compression and 35 cm of extension. Keep the moving block clear of any other welded path back to the frame. Attach a Wheel to the side of that block with its arrow pointing outward.

In the workshop click a face to attach a part. Right-click removes a part. Q cycles tool sets. R changes orientation. B connects a signal source to a destination. T selects a trigger. Enter runs or resets the experiment. J enables the jetpack. F pilots the first free Core. K manages blueprints, fleets and food. Click to fire in simulation. In connected orbit, click a turquoise deposit or use Y nearby. Press P for a raid.

### Powered hinges in the workshop

Open M and choose Crane · swing and lift. Press Enter to run. G turns the pedestal through 90°. Shift+G raises the weighted boom through 60° relative to that pedestal. Toggle them independently and watch the angles. Enter resets the rig for editing. Try moving the weight farther from the pivot to increase the torque needed to lift it.

On the second tool page select Hinge. T cycles through free rotation and 30°, 60°, 90° or 120° travel. R aims the axis, and X reverses travel before placement. Give the moving side clearance. An extra welded path across the joint locks it. G drives an unwired servo. B connects a switch, sensor or gate instead. The gauge shows the measured angle and current target. STALLED means a hinge has stopped short of its target. Check the load and clearance. The motor returns to zero when its signal turns off. These articulated machines run in the physics workshop. Island tippers still use a motor opposite a free bearing.

### Recover a distant plane

Open Vehicles on foot. The elected leader can choose Recover for a parked aircraft more than six metres beyond the home island radius. The drone reserves one robot and uses two battery units plus one per 100 metres from home, rounded up. The cost appears before dispatch. Use a battery and generators to store power. Only one recovery can run per crew.

Choose Watch recovery to follow the drone, then Escape to return. The cyan dot on the T chart shows the drone. The sling swings as the drone accelerates and brakes. If a new structure blocks landing, the drone looks for a clear pad. If all pads are occupied, move a machine or park a vehicle elsewhere. The robot resumes work once the aircraft is down. Saved missions resume on the next session.

## Building and flight

B opens the coastal building palette. Select a structure, move and look to position the preview, and rotate with R. Click to build or press Escape to cancel. The server verifies each site and charges the crew’s stores on acceptance.

The plane starts in chase view. Drag to orbit, scroll to zoom, Z to center, V for cockpit view. W and S adjust retained engine power. Pull back with Down or Shift, push forward with Up or C. A and D bank, Q and E operate the rudder. On the ground use Space to cut power and brake. The flight model uses assisted trim and a 64 m ceiling. Watch the vertical speed arrow as you flare. Touch down at less than 4 m/s of descent to keep your speed. A harder landing cuts the throttle and slows the plane. Twin floats ride the waves and drift with the local current. Hold Space to brake on water. Raise power with W and use Shift to take off again. The display keeps your touchdown descent rate through rollout and reports airborne strikes by part and velocity change. A wing strike turns the aircraft, and the other pilot feels the opposite impulse. Leave room for a 9.1 m wingspan when placing machines next to your runway. In older private campaigns, an aircraft at the exact original starting position shifts three metres to clear the wave buoy if the new parking space is empty.

After building, run `npm run test:boarding -- --case=trade` for a treaty, blueprint delivery and worker-built copy. Use `--case=sortie` for an automatic trip to a moving asteroid and back. Pass `--chrome=/path/to/chrome-headless-shell` for a Playwright installation. Screenshots go into the disposable evidence directory. For a remote test, `--proof=drawing,launched,failure` also prints matching JPEG frames as base64.

Run npm run test:boarding after building to exercise the browser with a disposable campaign. Set CHROME to the browser executable if needed. RIDGE_SURVEY=1 extends the test through a flight to Saffron, first-person mining and a hauler order.

## Spaceflight and shared crews

Board the rocket, then press Space or O to enter the orbital scene. T opens the travel chart in flight. Pick one of twelve worlds or a marked crystal deposit. The ship climbs, brakes and matches the destination’s motion using the installed engines. WASD cancels guidance. Choose a crystal asteroid and match its velocity to within 12 m/s, within 44 metres of the surface. The mining display shows relative speed. Holding still while the rock flies past is too fast. Flight assist follows the rock after arrival. Steer to disengage. Hold Y to collect crystal or click its deposit. A ship can carry four units, plus two per welded feeder. Each adds six kilograms, reducing acceleration and changing impact momentum. Choose Juniper and slow below 12 m/s within 45 metres of the launch pad to unload. Hand mining and ship mining share one cargo limit. Iron, copper, titanium and crystal each weigh six kilograms per unit. Cargo only reaches the tribe on delivery. Resetting a ship, rescue or disconnecting returns unbanked samples to their original deposits. F exits into a jetpack. The Islands button returns to the campaign through a scene change.

Forty deposits circle Juniper in five tilted rings. The distance from the centre sets each ring’s speed. Try timing an inner and an outer orbit. The inner rocks travel faster despite taking less time to get around. The server, visible crystals and collision shapes use the same circular two-body paths. These paths ignore perturbations from other worlds. Mining transfers the moving material’s momentum to the ship. The launch pad remains stationary in Juniper’s frame.

For one automatic mining trip, pilot a shared ship with up to 384 welded parts. Open T and scroll to Crystal belt. Check **Mine & return to Juniper** and choose a deposit. The chart lists the nearest deposits first with their remaining yield and shows acceleration with a full hold. Automatic trips require enough thrust to hover on Juniper with the expected cargo. The approach display estimates braking distance down to a relative 12 m/s along the line to the rock, ignoring gravity and drag. Your ship waits for a safe pickup speed, loads until full or depleted, then returns to the launch pad to bank the cargo. Steer to cancel. An empty target cancels the trip if you have no cargo aboard. K opens the shipyard for continuous deliveries by separate haulers.

Juniper has a 145 m radius in the orbital simulation. The island campaign uses its own flat chart. Planets follow seeded paths around a central sun in a rotating frame with Juniper fixed. The star is visual. Asteroid mining, crew fleets and player ships are shared. Planet terrain and guided flight are simulated locally.

Each of the eleven outer worlds has three shared veins. F releases the pilot into the jetpack near the landing site. The engines hold the ship over the moving surface. Approach within seven metres and click a vein or press Y to collect up to three units. The cargo display shows the minerals and added mass. Press F to resume piloting, then T and choose Juniper · Deliver cargo. Unloading requires a slow approach. The shipyard’s automated haulers have separate holds.

The electronics bench keeps four steel for construction. A rocket crew with an active blast furnace and no kiln can rebuild this reserve from iron and timber when coal and charcoal run out. Each steel costs one iron and three wood and leaves at least twenty wood in storage. A charcoal kiln produces more fuel per log.

Once rockets are unlocked, open the crew council with Tab on shore or the shipyard with K in space. The leader can cycle the material and quantity, then choose **Request ore**. Everyone sees the same order. In orbit, **Mine & return** flies a crystal run. For other ores, **Find** plots a course to a planet with a free vein. Mine on foot and return to Juniper. Loaded cargo is shown separately until it lands. Pilots and automated haulers both count. Surplus enters stores and closing a request leaves flight routes unchanged.

For automation, U spends two steel and one CPU on a drill. It extracts one unit every five seconds and pauses at sixteen units in storage. F resumes piloting. Open K, check the selected drill and build a hauler or reassign an existing one. A loaded hauler finishes its delivery before switching destinations. Each delivery adds the actual iron, copper, titanium or crystal to the crew stockpile. Check B → Cargo routes on the island to compare production, storage, freight in transit and deliveries. A depleted vein replenishes after five minutes of simulation.

F pilots the first unanchored core with engines. Hold Space to climb at least 25 m above the surface. Press R to build up sideways speed. Once the engines cut out, coast under gravity. Use V and zoom out to see the predicted path. Orange marks a possible planet impact. W applies forward thrust in free flight, S applies reverse thrust, and O restores assisted flight. The forecast assumes no future thrust and ignores collisions with smaller bodies. Near a planet the simulation uses planet-relative gravity. At greater distances the twelve planetary gravity fields blend together.

Juniper and Saffron are sheltered. The other planets have shared interceptor patrols over their mining sites. T marks guarded destinations. Click an interceptor to shoot it from a ship with a cannon or with your hand tool outside. While piloting, press X to frame your ship and the nearest visible patrol within 295 metres. Scroll to zoom. Drag or press X again to release the camera. Tracking leaves your controls and course unchanged. Hold E in orbit view to fire at the tracked patrol, or the nearest visible one if free. In first person E shoots forward. A patrol marks a spot with an amber beam for 1.2 seconds. Move at least five metres from that spot to dodge. Use the planet for cover or send an escort to protect an automated route.

Disabling a patrol gives the crew that landed the final manual shot two iron. The patrol returns after 90 seconds of simulation. Your shield recharges after six seconds without damage. If it runs out, the crew rescues you at Juniper and unbanked crystals return to their asteroids. P runs a separate local practice raid.

In connected orbit, K opens the crew shipyard. Select an asteroid and build a hauler or an armed escort. The yard copies the piloted core's welded blocks. Engines and weight affect acceleration and speed. Feeder modules increase cargo space. A cannon is required for an escort. Each build consumes island iron, steel and a CPU. The crew can maintain up to eight vessels. Automatic replacement spends the same resources on each new copy. Haulers deplete shared asteroids, and the crew receives crystals when the ship returns. A crew's fleet keeps working while someone is in the world. The host saves outstanding orders and cargo.

To automate a production run, pilot the design you want copied and open K. The leader chooses a destination, cycles **Copies** and **Hauler** or **Escort**, then queues the order. The yard holds up to eight berths, including unpaid orders. The queued blueprint survives a refit, disconnection or restart. The crew works on one queued hull at a time, paying when each starts. Immediate builds still work in free berths.

K in orbit and Tab on shore show unpaid costs, missing materials and each ship’s construction progress, health and activity. The leader can toggle replacement from either location. Workers collect iron, copper, coal and quartz from accessible deposits. Supply a blast furnace, chip stations and power or craft the missing parts manually. Machine controls still apply. Tribe construction takes precedence over queued launches. The leader can cancel unstarted copies from either board. Paid vessels stay in the fleet. With replacement enabled, a loss creates new demand for its original design and costs. Run `RIDGE_YARD=1 npm run test:boarding` for a two-hauler browser scenario with no starting coal or quartz.

Each asteroid hauler brakes using its available thrust and collects up to three crystals every 0.65 seconds. More cargo means more inertia. Turn on Auto-prospect in K to move on after a rock runs dry. Haulers finish deliveries first, then choose an unassigned asteroid with a short round trip per available crystal. Escorts move with the last hauler on the old route. Turn it off to keep the current routes and wait for regrowth. Check K or B → Cargo routes for remaining ore, hold levels and completed deliveries.

Nearby ship and patrol motion targets 60 updates per second in orbit. The host sends positions, orientations and beam warnings between full 10 Hz updates. Distant fleets, inventories, shipyard orders and asteroid reserves stay on the full update schedule. Clients without the fast stream can still join.

Other pilots see the orientation and layout of a ship with up to 384 welded blocks. Nearby ships outside the launch zone exchange impulses on contact. Connected pilots have a 320 m/s speed limit and a 7 km system boundary. This uses rounded part contacts and client-reported motion. Separate articulated assemblies and loose cargo remain local. The offline workshop keeps its separate experiment inventory and fleet simulation.

![Island navigation](evidence/iron-island.jpg)

### Fly together

Wait for a teammate to take the front seat. Open **Vehicles → Fly with** to walk to the rear seat, or press K beside the plane. A moving plane must land and slow below 3 m/s. A second person adds 65 kg to the 520 kg plane. Allow more runway before climbing.

As navigator, press V to look over the pilot’s shoulder and T to suggest a landing island. The pilot can mark your suggestion with K. Press K in the rear seat to request flight controls. The pilot has 15 seconds to press Enter or click **Give controls**. You swap seats with the same airspeed, throttle and bank. If the pilot disconnects the navigator takes over. F lets either player step out after landing.

Run `RIDGE_TANDEM=1 npm run test:boarding` for the browser flight scenario. The network suite also checks airborne control transfer and recovery after losing the pilot.

### Seaplane cockpit

Board a plane for the orbit camera. V switches to the pilot seat. Drag to look over either wing while flying and press Z to face forward. On the left, each tick is 5 m/s of horizontal ground speed. The middle bar shows the horizon relative to the wings. On the right, straight up means level flight. Each tick clockwise means 2 m/s of climb and each tick counterclockwise means 2 m/s of descent.

## Verification

Run `npm run test:campaign` for eight independent beach-to-space scenarios. For one tribe, run `RIDGE_SCENARIO=islands node host.mjs --test --voyage --expedition=0` with a number from 0 to 7. Each starts without stock, plays the first iron shipment, uses the chart recommendations, fights monsters, builds outposts, hires workers, launches a rocket and delivers asteroid cargo. The orbital leg replays pilot position and velocity messages through the host. The separate flight tests exercise the browser physics. These scenarios disable campaign saving.

Use `RIDGE_AIR=1 RIDGE_COCKPIT=1 npm run test:boarding` for a takeoff from the pilot seat followed by a chase view landing.

On Linux, set `RIDGE_HOST_CPUS` and `RIDGE_CLIENT_CPUS` to separate comma-separated lists of available CPU numbers for a load run. Choose different physical cores using `lscpu -e=CPU,CORE`. This uses taskset on the temporary host and load driver only. World sample spacing measures elapsed game time between received states. The reported gaps measure real time between callbacks, including any delays in the client. A loopback result does not measure browser rendering or internet latency.

Run `RIDGE_HARBOR=1 npm run test:boarding` to taxi a seaplane into a moored motorboat and check the cockpit impact readout in a disposable save.

Run `RIDGE_LIFT=1 npm run test:boarding` on the built game to take off, land on water, return home on foot with rescue, dispatch the drone, watch the lift and board again.

The shared host handles WebSocket traffic on a separate thread. The simulation still owns every player, runs physics at 120 Hz and targets 60 movement updates per second. A slow connection can skip snapshots and resume from its own last queued state. The private campaign keeps the direct socket path and its 240 Hz physics. Set `RIDGE_SOCKET_THREAD=0` to compare the shared host with direct delivery, or `RIDGE_SOCKET_THREAD=1` to try threaded delivery in private play.

To measure a moving crowd on a disposable local host, run `RIDGE_PROFILE=1 RIDGE_TEST_PLAYERS=128 RIDGE_STEPS=120 RIDGE_SPREAD=1 node scenarios/multiplayer.mjs --load` after building. Set `RIDGE_INPUT_HZ=60` for browser-rate movement input. Use `RIDGE_CLIENT_THREADS=3` to split clients across three threads for the same timed interval. The test checks movement, turning and crew isolation and fails if any group sends fewer than 80% of the requested commands per second. Set `RIDGE_JSON_INPUT=1` to compare against text commands without changing the snapshot format. The report includes the slowest client's update rate, time between frames, bandwidth and server timing. Island tests also report how many simulated seconds the slowest client saw per real second. A low ratio can reveal a stalled simulation or queued updates even when many packets arrive. These measurements include the local client workload and exclude rendering and internet latency.

Browsers request `/mp?patch=4` for compact walking steps and roster changes. Near and distant groups send names on arrival or rename and drop departed IDs. Set `RIDGE_V3=1` to compare with whole name lists. The browser adjusts interpolation delay during sustained network gaps, up to 125 ms at 60 Hz, and eases back toward two ticks when delivery recovers. When builders cross a visibility boundary, the host skips departed rows and inserts absolute poses for new arrivals. It keeps relative movement for the rest. Unchanged workers, ships, rovers and monsters reuse their last delivered state. Set `RIDGE_V2=1` for the earlier roster format. Position and turn deltas use signed bytes when they fit the existing precision. Sudden turns, vehicle banking and longer strides keep the wide format. Set `RIDGE_WIDE=1` on the island load test for a comparison with first-generation patches. The server still supports both older clients and full frames.

Run `RIDGE_CLIENT_THREADS=4 RIDGE_TEST_PLAYERS=256 RIDGE_STEPS=150 RIDGE_INPUT_HZ=60 RIDGE_SPREAD=1 node scenarios/multiplayer.mjs --mixed` for 15 seconds of concurrent shore and orbital movement. This disposable world uses eight crews with distinct stores. The driver checks roster membership, visible pilots, moving hulls and crew inventories, then reports update rates separately. These loopback measurements exclude rendering and internet latency.

For a crowded classroom Wi-Fi network, start the shared campaign with `RIDGE_CLASSROOM=1 RIDGE_BIND=lan npm run shared`. Physics still runs at 120 Hz. Clients exchange positions at 30 Hz. Leave out RIDGE_CLASSROOM for 60 Hz. Orbit clients that request version 4 can receive compressed fleet and sector frames. The browser also requests `fleet=2` to compress changes in each crew’s fleet, stock and mining orders against its last delivered copy. If a pilot falls behind the crew, the host sends a fresh fleet before resuming patches. Set `RIDGE_ORBIT_V4=1` in the network scenario to compare full frames. Each binary pose uses 45 bytes while piloting, 29 bytes during EVA with velocity, or 17 bytes for legacy EVA without velocity. Prior clients still use JSON controls and uncompressed frames.

Updated shared clients acknowledge every eight binary snapshots. Each connection can have up to sixteen outstanding snapshots, with the last two slots reserved for world updates. A stalled browser pauses its own stream. On recovery it receives changes from its last delivered state. The game keeps simulating while it waits. Large shore frames use the same compression as orbital frames. Single-player and older clients keep their existing delivery mode.

Compare `npm run test:network -- --classroom --crowd128 --unpaced` and `npm run test:network -- --classroom --crowd128` on the same host to measure the previous and current streams with 64 pilots and 64 players on shore. These are loopback tests. Wi-Fi needs a separate client machine.

Run `npm run test:network -- --classroom` for a 15-second mixed classroom check at 30 updates per second on one machine. Set RIDGE_TEST_PLAYERS and RIDGE_CLIENT_THREADS to vary the group size. Use `npm run --silent build -- --emit-gzip` for remote builds that need to return the browser page as a single JSON record. Decode the base64 gzip field, decompress it and compare the SHA-256 digest of the page with sha256.

For a two-device test on a trusted 192.168.x.x network, run `RIDGE_CLASSROOM=1 node scenarios/multiplayer.mjs --mixed --class-host` on the host after building. On the second computer, prefix `RIDGE_CLIENT_THREADS=2 RIDGE_TEST_PLAYERS=8 RIDGE_STEPS=150 node scenarios/multiplayer.mjs --mixed` with the printed RIDGE_CLASS_WORLD assignment. The driver checks the disposable world marker before joining. Only run one driver per test world. This test seeds eight crews in temporary storage and ends on the last disconnect or after three minutes. Watch the minimum update rate, p99 gap and world time separately. A passing movement check alone doesn't guarantee smooth play.

To escort another player or an automated ship, pilot your ship within 260 m of a crew vessel, open the solar chart with T and choose **Form up**. Engines match the other ship's velocity and aim for a fixed offset beside and above it. Hull dimensions affect spacing. Watch the distance and position error. Heavy freighters can fall behind, and you still need to steer around obstacles. WASD, changing flight mode or losing the leader releases the formation. Run `RIDGE_WING=1 npm run test:boarding` to exercise the browser with another pilot.

For a shared orbital formation test, run `RIDGE_CLIENT_THREADS=3 RIDGE_TEST_PLAYERS=64 RIDGE_STEPS=80 RIDGE_INPUT_HZ=60 node scenarios/multiplayer.mjs --formation`. This uses a temporary eight-crew campaign with rocket technology. Every client checks another pilot's movement, orientation and hull, plus its own crew's inventory and yard. By default, orbital motion sends centimetre and quaternion changes relative to the last full fleet. Each update stands alone against that fleet. Connections that missed it receive independent poses until their next full update. Set `RIDGE_ORBIT_V2=1` to compare against the older binary stream. Set `RIDGE_ORBIT_TEXT=1` for the same course with text packets. The byte counts cover received movement and fleet snapshots, excluding setup messages and transport overhead.

RIDGE_PATROL=1 npm run test:boarding flies to Lumen and tests the shared patrol encounter in a browser.

RIDGE_CHASSIS=1 npm run test:boarding checks the browser workflow from the suspension lab to the island campaign.

npm test checks actions, sailing, crew work, semiconductor production, direct Three.js raycasts, packed movement, shipyard costs, orbital flight using the Cannon simulation, and both starting profiles. npm run test:network uses temporary loopback hosts and real WebSocket clients on Node 22. It leaves the game saves alone. The scenario menu also exposes the campaign input checks and isolated engineering checks. npm run test:foundry is a separate browser check and requires an installed Chromium. None of the command-line simulation tests launches a browser.

## Limits

This is a development build. The host manages shared island movement, research, gathering, industry, votes and world resources. The host also manages orbital shipyards, automated convoys, pilot contact impulses, damage, treaties and asteroid yields. The host runs shared orbital patrols. Individual vehicle dynamics, workshop experiments and practice raids run locally. The pilot controller assists stability and thrust. Ocean physics approximate hull buoyancy, drag, wind and lift. Waterline collisions use oriented rectangles and terrain samples. Sailing freight shares waterline contacts with player boats. A rectangular hull approximates the moment of inertia and impact yaw decays with water drag. Island aircraft use contact spheres on the fuselage, canopy, wings and tail against other planes, launch towers and most machines. Terrain still supports the aircraft at its center. Seaplanes can strike piers, hulls, masts and windscreens with their floats and airframes. An off-center hit can turn both vehicles. Loaded boats are harder to push. Moored boats and parked aircraft stay fixed. Trees and pedestrians still do not block aircraft. Helpers can gather, craft and build in the island campaign. They do not yet perform every human activity. Tools support digital logic and mechanical assemblies, not arbitrary analog electronics.

The 512-connection admission setting is not a measured concurrent-user guarantee. There is no public deployment. RIDGE_BIND selects the listener and RIDGE_ORIGIN the allowed external origin when using a separate HTTPS front end. Public hosting still needs operational validation, durable player accounts, fair-play controls and real multi-client load testing. Shared islands remember a builder for up to 30 days using a browser cookie. Use a separate browser profile for each student. Opening another tab transfers control. Tab shows the save status in the tribe menu. A returning player keeps their name, crew, contribution, gear, supplies, health, hunger and land position. At sea or in orbit they return to the crew beach. Vehicles stay in the world and unbanked asteroid ore returns to the belt. Votes and leadership stay with the live session. Clients without cookies and new arrivals beyond 4,096 stored profiles play as guests. Clearing cookies loses access to that builder. Use a dedicated HTTPS origin for shared hosting.

The transport in ws.mjs comes from [Emberwild](https://github.com/Leif-Rydenfalk/emberwild/blob/main/server-mp/lib/ws.js). [Third-party notices](THIRD_PARTY_NOTICES.txt) cover Three.js, Cannon ES and Barlow.
