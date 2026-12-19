# Expedition action inventory

These are the additional actions registered by rules/index.mjs. The scenario in scenarios/expedition.mjs checks that each action changes state in a prepared situation. Some also have effect-specific assertions. This is not an end-to-end UI test.

| # | Tools page | Action | Effect |
|---|---|---|---|
| 1 | Fieldcraft | Trail sandals | Move 35% faster on land. |
| 2 | Fieldcraft | Swim fins | Double your surface swimming speed. |
| 3 | Fieldcraft | Harvest basket | Carry two additional pieces from each gather. |
| 4 | Fieldcraft | Rock pick | Recover double ore from mineral deposits. |
| 5 | Fieldcraft | Barbed hook | Halve the wait between fishing casts. |
| 6 | Fieldcraft | Hide coat | Halve hunger gain when walking on land. |
| 7 | Fieldcraft | Water flask | Store eight water portions instead of two. |
| 8 | Fieldcraft | Lamellar armor | Reduce every monster bite by four. |
| 9 | Fieldcraft | Survey optics | Extend gathering reach to 20 metres. |
| 10 | Fieldcraft | Medicine pouch | Restore 25 extra health when eating. |
| 11 | Provisioning | Gather fresh water | Collect at inland springs on high ground. |
| 12 | Provisioning | Drink | Spend water to recover all sprint energy. |
| 13 | Provisioning | Brew tonic | Water and a meal heal 45 health at a fire. |
| 14 | Provisioning | Smoke rations | Preserve two meals as a personal travel ration at a fire. |
| 15 | Provisioning | Eat travel ration | Uses your own food instead of tribe stores. |
| 16 | Provisioning | Rest at shelter | Recover health and energy after sitting out five seconds. |
| 17 | Provisioning | Bind shelter | Return here if rescued instead of the home beach. |
| 18 | Provisioning | Pack bedding | Remove your shelter respawn point. |
| 19 | Provisioning | Share a feast | Feed everyone nearby and improve trust. |
| 20 | Provisioning | Rescue flare | Mark your position for every member of your tribe for one minute. |
| 21 | Seamanship | Drop or weigh anchor | Stop drifting and hold position on water. |
| 22 | Seamanship | Cruise control | Keep forward thrust on without holding W. |
| 23 | Seamanship | Heading lock | Hold the vessel course while you look around. |
| 24 | Seamanship | Drift mode | Cut propulsion and coast on momentum and current. |
| 25 | Seamanship | Raise or lower sail | Use the prevailing wind to push the raft or boat. |
| 26 | Structures | Well | Refill nearby flasks automatically. |
| 27 | Structures | Orchard | Grow fruit every four production turns. |
| 28 | Structures | Granary | Increase settlement food storage by 200. |
| 29 | Structures | Charcoal kiln | Turn wood into furnace fuel. |
| 30 | Structures | Blast furnace | Smelt iron using coal or charcoal. Rocket crews short of steel can burn three spare wood instead. |
| 31 | Structures | Wind generator | Generate electricity based on the local trade wind. |
| 32 | Structures | Battery bank | Store up to 40 excess grid units. |
| 33 | Structures | Irrigation pump | Spend one power to water all gardens on this island. |
| 34 | Structures | Electronics bench | Use power to make boards from copper and steel, retaining four steel for building. |
| 35 | Structures | Power drill | Automatically mine the current island with two power. |
| 36 | Structures | Sawmill | Mill three timber into six planks for construction. |
| 37 | Structures | Clinic | Spend a meal to heal a nearby injured resident. |
| 38 | Structures | Defense tower | Protect a 30 m perimeter with powered shots. |
| 39 | Structures | Reclaimer | Process recovered wreckage into iron and copper. |
| 40 | Structures | Charging dock | Trade power for a second robotic mining cycle. |
| 41 | Production | Pause nearest machine | Toggle operation within five metres. Idle machines use no power. |
| 42 | Production | Dismantle structure | Recover two timber and scrap from a nearby structure. |
| 43 | Production | Change grid priority | Rotate priority between food, defense, and industry. |
| 44 | Production | Emergency generator | Burn two charcoal to store 12 units in a battery. |
| 45 | Production | Compost | Spend two meals to produce three fertilizer. |
| 46 | Production | Hand water | Use flask water at a garden to add two meals. |
| 47 | Production | Replant grove | Restore eight local wood nodes from planks and compost. |
| 48 | Production | Reinforce armor | Spend two steel for a personal 30-point damage shield. |
| 49 | Production | Assemble labor robot | Use two circuit boards and two steel to build a robot. |
| 50 | Production | Scavenge battlefield | Collect scrap near defeated monsters. |
| 51 | Government | Appoint deputy | Delegate labor and recruitment to the most productive other worker. |
| 52 | Government | Recall deputy | Remove delegated labor authority. |
| 53 | Government | Transfer office | Hand the leadership to your appointed deputy. |
| 54 | Government | Emergency rationing | Halve workers’ food consumption in exchange for lower trust. |
| 55 | Government | Pay workers | Use one iron per production cycle to raise trust. |
| 56 | Government | Levy duties | Divert one in four hand-gathered goods to a protected reserve. |
| 57 | Government | Release reserves | Transfer the entire public reserve to the shared stockpile. |
| 58 | Government | Declare sanctuary | Spend five food to pacify monsters near your people for 45 seconds. |
| 59 | Government | Call a referendum | Vote on the new labor policy for the next 45 seconds. |
| 60 | Government | Cast policy vote | Cycle your vote between balanced, farming or extraction. |
| 61 | Government | Call strike | Pause mining for 20 seconds at low trust, forcing a food subsidy. |
| 62 | Government | Donate personal rations | Transfer a travel ration to the tribe for two meals and influence. |
| 63 | Government | Extended shift | Spend extra meals for faster extraction. |
| 64 | Government | Apprenticeship | Spend six planks and four meals training a new builder. |
| 65 | Government | Island festival | Spend 10 meals to end a strike and restore 25 trust. |
| 66 | Government | Emergency buyback | Spend three steel to refill emergency wood and food. |
| 67 | Diplomacy | Select partner | Cycle to the next other tribe for diplomatic actions. |
| 68 | Diplomacy | Deliver relief | Send five meals and gain reputation from the recipient. |
| 69 | Diplomacy | Visit ally | Travel to an allied beach with two travel rations. |
| 70 | Diplomacy | Transfer technology | Teach an ally one of your discoveries. |
| 71 | Diplomacy | Impose embargo | Block exchange with one tribe until the embargo is lifted. |
| 72 | Diplomacy | Automate barter | Every 30 seconds offer two wood for one surplus ore from this ally. |
| 73 | Diplomacy | Cede outpost | Give an ally ownership of the outpost where you stand. |
| 74 | Diplomacy | Reject treaty | Withdraw an incoming treaty offer. |
| 75 | Diplomacy | Federate | Share a score bonus with an ally after building 24 reputation. |
| 76 | Navigation | Compass | Show heading in degrees. |
| 77 | Navigation | Ship instruments | Display speed, altitude and coordinates. |
| 78 | Navigation | Wind vane | Show local wind, current and wave power. |
| 79 | Navigation | Depth sounder | Measure depth below the hull. |
| 80 | Navigation | Spyglass | Zoom into distant islands. |
| 81 | Navigation | Island chart | Plot known islands, yourself, and the selected waypoint. |
| 82 | Navigation | Threat alerts | Show range and bearing of the closest monster. |
| 83 | Navigation | Mark location | Remember this location as a personal waypoint. |
| 84 | Navigation | Ore locator | Cycle through timber, iron, copper, titanium and crystal sources. |
| 85 | Navigation | Follow waypoint | Steer a vessel to your pin and brake on arrival. |
| 86 | Navigation | Recover drift cargo | Scavenge timber and iron offshore once per minute. |
| 87 | Navigation | Overdrive | Spend charcoal for 20 seconds of boosted motor thrust. |
| 88 | Navigation | Flood ballast | Toggle ballast to reduce wave motion and top speed. |
| 89 | Navigation | Flight trim | Level a plane at cruising altitude without holding climb. |
| 90 | Navigation | Bail out | Leave an airborne plane with a slow descent. |
| 91 | Defense | Scattershot | Fire five stones over an arc. |
| 92 | Defense | Sweeping strike | Damage all monsters within five metres. |
| 93 | Defense | Smoke screen | Hide from hostile creatures for 12 seconds. |
| 94 | Defense | Throw bait | Draw nearby creatures to a decoy. |
| 95 | Defense | Slowing trap | Slow nearby monsters for ten seconds. |
| 96 | Defense | First aid | Heal injured teammates nearby. |
| 97 | Defense | Dodge | Short forward burst on foot. |
| 98 | Defense | Piercing shot | Fire one fast high-impact shot at the cost of iron. |
| 99 | Defense | Spiked guard | Reflect bite damage for 15 seconds. |
| 100 | Defense | Rally | Restore stamina and ready allies’ weapons. |
| 101 | Marine power | Tidal rotor | Convert current into power near a claimed coast. |
| 102 | Marine power | Wave buoy | Collect energy from waves. |
| 103 | Chip factory | Quartz furnace | Combine quartz and coal to make silicon. |
| 104 | Chip factory | Purifier | Remove impurities. |
| 105 | Chip factory | Crystal grower | Grow a silicon ingot. |
| 106 | Chip factory | Wafer saw | Slice and polish wafers. |
| 107 | Chip factory | Chip fab | Pattern circuits, add copper connections and cut dies. |
| 108 | Chip factory | Test and package | Turn dies into packaged processors. |
| 109 | Chip factory | Build a programmable robot | Use a processor, a board and steel to expand the crew. |
