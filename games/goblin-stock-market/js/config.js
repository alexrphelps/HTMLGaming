(function (window) {
    'use strict';

    const GoblinStockMarket = window.GoblinStockMarket || {};

    GoblinStockMarket.CONFIG = {
        maxDays: 30,
        startingGold: 120,
        startingCapacity: 12,
        panicUses: 1,
        blackMarketUnlockDay: 13,
        rivalUnlockDay: 9,
        crisisUnlockDay: 19,
        phases: [
            {
                id: 'scrappy',
                label: 'Scrappy Stall',
                startDay: 1,
                summary: 'Buy low, sell high, and learn why demand and supply move price.'
            },
            {
                id: 'company',
                label: 'Questionable Company',
                startDay: 9,
                summary: 'Build a terrible company, store more goods, and attract rival attention.'
            },
            {
                id: 'menace',
                label: 'Market Menace',
                startDay: 19,
                summary: 'Manipulate supply, survive crises, and retire into a strange legend.'
            }
        ],
        retirement: {
            wealthTarget: 2500,
            monopolyTarget: 0.7,
            reputationTarget: 100,
            chaosTarget: 3
        },
        marketActions: {
            hoardThreshold: 0.3,
            artificialScarcity: {
                unlockDay: 9,
                cost: 35,
                demand: 20,
                supply: -18,
                legalHeat: 14,
                investigationChance: 0.24
            },
            dumping: {
                unlockDay: 19,
                revenueMultiplier: 0.55,
                demand: -16,
                supplyPerUnit: 3,
                legalHeat: 6
            }
        },
        factions: [
            { id: 'goblin-merchants', name: 'Goblin Merchants', likes: 'Aggressive trading and profitable chaos.' },
            { id: 'royal-bank', name: 'Royal Bank', likes: 'Clean legal profit and boring ledgers.' },
            { id: 'witches', name: 'Witches', likes: 'Mushrooms, curses, candles, and suspicious bargains.' },
            { id: 'orc-clans', name: 'Orc Clans', likes: 'War goods, teeth, and decisive hoarding.' },
            { id: 'rat-kingdom', name: 'Rat Kingdom', likes: 'Rat futures, warehouse protection, and snack bribes.' },
            { id: 'wizard-guild', name: 'Wizard Guild', likes: 'Moonlight, hats, time goods, and bad predictions.' },
            { id: 'smugglers', name: 'Smugglers', likes: 'Black market trades and not asking follow-up questions.' }
        ],
        goods: [
            {
                id: 'cursed-socks',
                name: 'Cursed Socks',
                basePrice: 8,
                supply: 50,
                demand: 46,
                marketSize: 110,
                volatility: 0.16,
                risk: 'Low Risk',
                unlockDay: 1,
                faction: 'goblin-merchants',
                storageRisk: { type: 'curse-spread', chance: 0.04, lossRate: 0.05 },
                flavor: 'Warm, itchy, and legally haunted. New traders love them because mistakes are cheap.'
            },
            {
                id: 'dragon-teeth',
                name: 'Dragon Teeth',
                basePrice: 25,
                supply: 34,
                demand: 32,
                marketSize: 86,
                volatility: 0.24,
                risk: 'Swingy',
                unlockDay: 1,
                faction: 'orc-clans',
                storageRisk: { type: 'thieves', chance: 0.08, lossRate: 0.12 },
                flavor: 'Popular with swordsmiths, dentists, and anyone trying to look brave at breakfast.'
            },
            {
                id: 'suspicious-mushrooms',
                name: 'Suspicious Mushrooms',
                basePrice: 14,
                supply: 44,
                demand: 38,
                marketSize: 95,
                volatility: 0.28,
                risk: 'Spoils Fast',
                unlockDay: 1,
                faction: 'witches',
                guardUpgrade: 'mushroom-crate',
                storageRisk: { type: 'rot-or-multiply', chance: 0.16, lossRate: 0.18 },
                flavor: 'They hum at night. Some buyers call that freshness. Others call it a warning.'
            },
            {
                id: 'haunted-turnips',
                name: 'Haunted Turnips',
                basePrice: 10,
                supply: 52,
                demand: 34,
                marketSize: 116,
                volatility: 0.18,
                risk: 'Odd',
                unlockDay: 1,
                faction: 'witches',
                storageRisk: { type: 'restless', chance: 0.07, lossRate: 0.1 },
                flavor: 'Reliable soup stock until the soup starts making eye contact.'
            },
            {
                id: 'bottled-moonlight',
                name: 'Bottled Moonlight',
                basePrice: 38,
                supply: 24,
                demand: 30,
                marketSize: 64,
                volatility: 0.3,
                risk: 'Rare',
                unlockDay: 4,
                faction: 'wizard-guild',
                storageRisk: { type: 'evaporation', chance: 0.06, lossRate: 0.08 },
                flavor: 'Clerks charge extra for bottles that still glow after being insulted.'
            },
            {
                id: 'imitation-phoenix-ash',
                name: 'Imitation Phoenix Ash',
                basePrice: 31,
                supply: 29,
                demand: 27,
                marketSize: 72,
                volatility: 0.34,
                risk: 'Fraud-Prone',
                unlockDay: 6,
                faction: 'wizard-guild',
                storageRisk: { type: 'audit', chance: 0.07, lossRate: 0.12 },
                flavor: 'Almost certainly not from a phoenix, but the label has excellent handwriting.'
            },
            {
                id: 'royal-jelly-beans',
                name: 'Royal Jelly Beans',
                basePrice: 18,
                supply: 40,
                demand: 36,
                marketSize: 90,
                volatility: 0.22,
                risk: 'Seasonal',
                unlockDay: 8,
                faction: 'royal-bank',
                storageRisk: { type: 'court-tax', chance: 0.05, lossRate: 0.07 },
                flavor: 'Tiny sweets with enormous court politics. Never lick the purple ones first.'
            },
            {
                id: 'bottled-screams',
                name: 'Bottled Screams',
                basePrice: 48,
                supply: 18,
                demand: 24,
                marketSize: 48,
                volatility: 0.42,
                risk: 'Illegal Noise',
                unlockDay: 13,
                blackMarket: true,
                faction: 'smugglers',
                storageRisk: { type: 'shatter', chance: 0.12, lossRate: 0.2 },
                flavor: 'Premium panic in corked glass. Illegal after sunset and before lunch.'
            },
            {
                id: 'unlicensed-dragon-eggs',
                name: 'Unlicensed Dragon Eggs',
                basePrice: 76,
                supply: 12,
                demand: 18,
                marketSize: 34,
                volatility: 0.48,
                risk: 'Inspection Bait',
                unlockDay: 15,
                blackMarket: true,
                faction: 'orc-clans',
                storageRisk: { type: 'hatching', chance: 0.13, lossRate: 0.22 },
                flavor: 'Warm, expensive, and very difficult to explain to a royal inspector.'
            },
            {
                id: 'counterfeit-wizard-hats',
                name: 'Counterfeit Wizard Hats',
                basePrice: 34,
                supply: 22,
                demand: 26,
                marketSize: 55,
                volatility: 0.36,
                risk: 'Fake Magic',
                unlockDay: 16,
                blackMarket: true,
                faction: 'wizard-guild',
                storageRisk: { type: 'hat-mutiny', chance: 0.08, lossRate: 0.1 },
                flavor: 'Pointy enough for parties. Not legally pointy enough for court.'
            },
            {
                id: 'vampire-umbrellas',
                name: 'Vampire Umbrellas',
                basePrice: 41,
                supply: 20,
                demand: 23,
                marketSize: 50,
                volatility: 0.38,
                risk: 'Noon Sensitive',
                unlockDay: 17,
                blackMarket: true,
                faction: 'smugglers',
                storageRisk: { type: 'midday-fade', chance: 0.09, lossRate: 0.13 },
                flavor: 'Shade for clients who hiss at curtains. Warranty void in sunlight.'
            },
            {
                id: 'illegal-moon-cheese',
                name: 'Illegal Moon Cheese',
                basePrice: 52,
                supply: 15,
                demand: 21,
                marketSize: 42,
                volatility: 0.44,
                risk: 'Smuggler Favorite',
                unlockDay: 18,
                blackMarket: true,
                faction: 'smugglers',
                storageRisk: { type: 'curdle', chance: 0.11, lossRate: 0.18 },
                flavor: 'A soft cheese with hard legal consequences.'
            },
            {
                id: 'time-pickles',
                name: 'Time Pickles',
                basePrice: 63,
                supply: 13,
                demand: 20,
                marketSize: 39,
                volatility: 0.5,
                risk: 'Chrono-Brined',
                unlockDay: 19,
                blackMarket: true,
                faction: 'wizard-guild',
                storageRisk: { type: 'yesterday', chance: 0.1, lossRate: 0.16 },
                flavor: 'Crunchy last week, profitable tomorrow, confusing today.'
            }
        ],
        events: [
            {
                id: 'sock-mandate',
                tag: 'Demand Spike',
                headline: 'Town Watch Orders Double Socks For Curse Season',
                rumor: 'Guards are measuring ankles outside the west gate.',
                explanation: 'More buyers want cursed socks at the same time, so demand rises and the price usually climbs.',
                effects: [
                    {
                        goodId: 'cursed-socks',
                        demand: 34,
                        supply: -4,
                        lesson: 'Demand jumped because every guard wants spare socks. More buyers pushed the price up.'
                    }
                ]
            },
            {
                id: 'dragon-dentist',
                tag: 'Supply Flood',
                headline: 'Dragon Dentist Dumps Crates Of Baby Teeth',
                rumor: 'A dentist has rented three carts and one nervous bard.',
                explanation: 'A flood of dragon teeth hits the market, so buyers have more choices and the price tends to fall.',
                effects: [
                    {
                        goodId: 'dragon-teeth',
                        demand: -6,
                        supply: 24,
                        lesson: 'Supply flooded the stalls. When there are more teeth than buyers, the price falls.'
                    }
                ]
            },
            {
                id: 'mushroom-ban',
                tag: 'Scandal',
                headline: 'Chef Guild Says Mushrooms Are Looking Back',
                rumor: 'Soup inspectors are carrying tiny blindfolds.',
                explanation: 'Buyers get nervous, so demand falls and mushroom prices usually drop.',
                effects: [
                    {
                        goodId: 'suspicious-mushrooms',
                        demand: -28,
                        supply: 8,
                        lesson: 'A scandal scared buyers away. Less demand means sellers cut prices to move stock.'
                    }
                ]
            },
            {
                id: 'turnip-haunting',
                tag: 'Shortage',
                headline: 'Haunted Turnips Escape Into The Cemetery',
                rumor: 'Farmers are hiring shovel wizards for night shifts.',
                explanation: 'Fewer turnips reach market, so supply falls and the remaining turnips become pricier.',
                effects: [
                    {
                        goodId: 'haunted-turnips',
                        demand: 16,
                        supply: -22,
                        lesson: 'Supply shrank when turnips ran away. Scarcer goods can sell for more.'
                    }
                ]
            },
            {
                id: 'moon-festival',
                tag: 'Demand Spike',
                headline: 'Moon Festival Announces Bring-Your-Own-Glow Rule',
                rumor: 'Priests are polishing empty bottles and humming at the sky.',
                explanation: 'A festival creates new buyers for bottled moonlight, lifting demand.',
                effects: [
                    {
                        goodId: 'bottled-moonlight',
                        demand: 30,
                        supply: -6,
                        lesson: 'A festival made moonlight useful to more people. Demand rose, so price followed.'
                    }
                ]
            },
            {
                id: 'phoenix-audit',
                tag: 'Scandal',
                headline: 'Royal Auditors Ask If Phoenix Ash Is Just Fireplace Dust',
                rumor: 'A clerk bought a magnifying glass and looks too pleased.',
                explanation: 'Trust drops when a good might be fake, so buyers pay less.',
                effects: [
                    {
                        goodId: 'imitation-phoenix-ash',
                        demand: -24,
                        supply: 12,
                        lesson: 'A fraud scare made buyers cautious. Lower trust lowered demand and price.'
                    }
                ]
            },
            {
                id: 'jelly-wedding',
                tag: 'Demand Spike',
                headline: 'Royal Wedding Menu Requires Questionable Jelly Beans',
                rumor: 'Palace chefs are counting beans with tiny crowns.',
                explanation: 'A big single buyer enters the market, so demand rises fast.',
                effects: [
                    {
                        goodId: 'royal-jelly-beans',
                        demand: 32,
                        supply: -5,
                        lesson: 'The palace became a huge buyer. A big buyer can lift demand and price.'
                    }
                ]
            },
            {
                id: 'adventurer-strike',
                tag: 'Market Slump',
                headline: 'Adventurers Strike Until Taverns Add Chair Backs',
                rumor: 'Quest boards are full, taverns are louder, and nobody is buying rope.',
                explanation: 'When adventurers stop shopping, many fantasy goods lose demand for a day.',
                effects: [
                    {
                        goodId: 'dragon-teeth',
                        demand: -14,
                        supply: 4,
                        lesson: 'Fewer adventurers needed trophies. Lower demand pulled dragon teeth down.'
                    },
                    {
                        goodId: 'cursed-socks',
                        demand: -10,
                        supply: 5,
                        lesson: 'Fewer adventurers needed replacement socks. Lower demand softened the price.'
                    }
                ]
            },
            {
                id: 'scream-opera',
                tag: 'Black Market Spike',
                headline: 'Underground Opera Requires Bottled Screams In Bulk',
                rumor: 'A masked singer is paying extra for glass that rattles.',
                explanation: 'Forbidden buyers pay more when legal sellers cannot enter the market.',
                minDay: 13,
                effects: [
                    {
                        goodId: 'bottled-screams',
                        demand: 28,
                        supply: -5,
                        lesson: 'Black market demand rose because only risky sellers can supply the opera.'
                    }
                ]
            },
            {
                id: 'moon-cheese-raid',
                tag: 'Royal Inspection',
                headline: 'Moon Cheese Inspectors Find Suspicious Crumbs',
                rumor: 'Inspectors are sniffing picnic baskets near the docks.',
                explanation: 'Inspection risk scares black-market buyers and may lead to confiscation.',
                minDay: 13,
                effects: [
                    {
                        goodId: 'illegal-moon-cheese',
                        demand: -22,
                        supply: 10,
                        lesson: 'Inspection risk scared buyers away. Illegal goods can lose demand fast.'
                    }
                ]
            },
            {
                id: 'hat-convention',
                tag: 'Wizard Boom',
                headline: 'Wizard Convention Announces Pointy Dress Code',
                rumor: 'Every apprentice is measuring hat angles with a protractor.',
                explanation: 'A big convention creates demand for magical-looking hats, even fake ones.',
                minDay: 16,
                effects: [
                    {
                        goodId: 'counterfeit-wizard-hats',
                        demand: 34,
                        supply: -6,
                        lesson: 'A convention made counterfeit hats useful, so demand and price climbed.'
                    }
                ]
            }
        ],
        crises: [
            {
                id: 'great-sock-depression',
                name: 'Great Sock Depression',
                triggerGoodId: 'cursed-socks',
                headline: 'Great Sock Depression Begins After Everyone Discovers Shoes',
                explanation: 'A crisis is bigger than normal news: it hits supply, demand, rival pressure, and retirement risk.',
                effects: [
                    { goodId: 'cursed-socks', demand: -58, supply: 38, lesson: 'Demand collapsed because buyers decided shoes were enough. Sock hoards are suddenly dangerous.' }
                ]
            },
            {
                id: 'dragon-tooth-bubble',
                name: 'Dragon Tooth Bubble',
                triggerGoodId: 'dragon-teeth',
                headline: 'Dragon Tooth Bubble Pops After Dentist Announces Clearance Sale',
                explanation: 'Too many traders speculated on teeth. A supply flood turns confidence into panic.',
                effects: [
                    { goodId: 'dragon-teeth', demand: -34, supply: 44, lesson: 'Speculation failed when supply flooded the market. Price fell because buyers had too many choices.' }
                ]
            },
            {
                id: 'mushroom-panic',
                name: 'Mushroom Panic',
                triggerGoodId: 'suspicious-mushrooms',
                headline: 'Mushroom Panic: Probably Food, Probably Not',
                explanation: 'Confusing safety news makes buyers flee and witches bargain harder.',
                effects: [
                    { goodId: 'suspicious-mushrooms', demand: -42, supply: 18, lesson: 'Uncertainty crushed demand. Risky food goods can swing hard when trust breaks.' }
                ]
            },
            {
                id: 'royal-coin-shortage',
                name: 'Royal Coin Shortage',
                headline: 'Royal Coin Shortage Makes Everyone Hug Their Money',
                explanation: 'Buying power drops across the bazaar, so holding gold becomes valuable.',
                effects: [
                    { goodId: 'royal-jelly-beans', demand: -28, supply: 12, lesson: 'Coin shortages lower demand because buyers cannot spend freely.' },
                    { goodId: 'bottled-moonlight', demand: -18, supply: 8, lesson: 'Luxury buyers paused purchases. Price softened because gold itself became useful.' }
                ]
            },
            {
                id: 'bank-run',
                name: 'Bank Run',
                headline: 'Goblin Bank Run Turns Ledgers Into Doorstops',
                explanation: 'Financial fear raises legal pressure and punishes risky company behavior.',
                legalHeat: 18,
                effects: [
                    { goodId: 'imitation-phoenix-ash', demand: -18, supply: 16, lesson: 'Trust-sensitive goods fall when banks wobble.' },
                    { goodId: 'counterfeit-wizard-hats', demand: -14, supply: 12, lesson: 'Fake luxury goods lose buyers during a panic.' }
                ]
            }
        ],
        rivals: [
            {
                id: 'gribnob',
                name: 'Gribnob the Sock Baron',
                targetGoodId: 'cursed-socks',
                style: 'Manipulates fashion news and hates sock hoards that are not his.',
                move: { demand: 14, supply: -5, legalHeat: 2 }
            },
            {
                id: 'vellum',
                name: 'Lady Vellum of the Ivory Bank',
                targetGoodId: 'royal-jelly-beans',
                style: 'Trades safely, pressures messy companies, and loves clean ledgers.',
                move: { demand: 8, supply: -4, legalHeat: 8 }
            },
            {
                id: 'big-mog',
                name: 'Big Mog, Turnip King',
                targetGoodId: 'haunted-turnips',
                style: 'Deals in unstable vegetables and accidental disasters.',
                move: { demand: 18, supply: -12, legalHeat: 4, chaos: 1 }
            },
            {
                id: 'rat-collective',
                name: 'The Rat Collective',
                targetGoodId: 'time-pickles',
                fallbackGoodId: 'dragon-teeth',
                style: 'Thousands of tiny investors in a very large coat.',
                move: { demand: 12, supply: -8, legalHeat: 5, theftChance: 0.2 }
            }
        ],
        upgrades: [
            {
                id: 'bigger-satchel',
                name: 'Bigger Satchel',
                cost: 42,
                effect: 'Add 8 inventory slots.',
                capacityBonus: 8,
                unlockDay: 1
            },
            {
                id: 'mushroom-crate',
                name: 'Chilled Mushroom Crate',
                cost: 34,
                effect: 'Bad mushroom news hits half as hard.',
                protectionGoodId: 'suspicious-mushrooms',
                badNewsMultiplier: 0.5,
                unlockDay: 1
            },
            {
                id: 'moon-ledger',
                name: 'Moonlit Ledger',
                cost: 55,
                effect: 'Unlock Bottled Moonlight early.',
                unlockGoodId: 'bottled-moonlight',
                unlockDay: 1
            },
            {
                id: 'legal-ish-department',
                name: 'Legal-ish Department',
                cost: 120,
                effect: 'Reduces fines and investigation heat.',
                legalHeatReduction: 0.55,
                unlockDay: 9
            },
            {
                id: 'rumor-ferret',
                name: 'Rumor Ferret',
                cost: 95,
                effect: 'Rumors become more reliable and tag crisis-adjacent tips.',
                rumorBoost: 12,
                unlockDay: 9
            },
            {
                id: 'warehouse-guard',
                name: 'Warehouse Guard',
                cost: 105,
                effect: 'Cuts storage losses and rival theft.',
                storageLossMultiplier: 0.45,
                unlockDay: 9
            },
            {
                id: 'smell-analytics',
                name: 'Smell-Based Analytics',
                cost: 88,
                effect: 'Food and curse goods suffer less from ordinary random drift.',
                foodVolatilityMultiplier: 0.72,
                unlockDay: 9
            },
            {
                id: 'intern-traders',
                name: 'Intern Goblins',
                cost: 140,
                effect: 'Automatically buys one cheap dipped item when there is room.',
                autoDipBuy: true,
                unlockDay: 13
            },
            {
                id: 'witch-accountant',
                name: 'Witch Accountant',
                cost: 155,
                effect: 'Improves retirement scoring by quietly misplacing fines.',
                fineRelief: 0.35,
                unlockDay: 13
            },
            {
                id: 'fancy-hat',
                name: 'Fancy Hat',
                cost: 75,
                effect: 'Increases investor confidence for no measurable reason.',
                reputationBonus: 5,
                unlockDay: 13
            }
        ]
    };

    window.GoblinStockMarket = GoblinStockMarket;
})(window);
