# Glossary

## The game and the app

| Term | Meaning |
|---|---|
| PvE | The game mode against the computer only. The app uses its quests and items |
| Raid | One match on a map |
| FIR | Found in raid: an item you took out of a raid yourself. Some quests and hideout levels only accept those |
| Quest, task | The same thing. The app says quest, tarkov.dev's data says task |
| Objective | One thing a quest asks for |
| Trader | Who gives quests and buys and sells |
| LL | Loyalty level of a trader, from 1 up |
| Kappa | The container given for finishing most of the quests. A common reason to track them |
| Hideout, station | Your base, and each thing you build in it. Each station has levels |
| Gate | In the quest graph: "complete that many of a trader's quests" before another opens |
| Group | Your own label for quests, such as "Raid night" |
| Category | A label for items: the game's own handbook categories, or yours |
| Tracked | A quest with your star: listed first, with larger pins |
| Own pin | A pin or drawing you made on a map |
| Trail | The line through the places where you took screenshots in a raid |

## The code

| Term | Meaning |
|---|---|
| Upstream | The original tarkov.dev website, which this repo is a fork of |
| Slice | One feature's part of the app's state, with the actions that change it (Redux Toolkit) |
| Sanitize | Reading saved data without trusting it: repair what can be repaired, drop the rest |
| Follower | Code that looks at a game folder every 2 seconds and reports what is new |
| Command | A Rust function the page can call, such as reading a log |
| Label | The shared code behind quest groups and item categories |
| Origin | Where an FIR need comes from: a quest, or a station's level |
| Membership | Which of the player's categories a FIR row is in, and whether by hand or by a rule |
| Base map, variant | Factory is the base map and Night Factory a variant. They share quests, pins and photos |
