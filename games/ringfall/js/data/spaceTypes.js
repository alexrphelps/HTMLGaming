(function initRingfallSpaceTypes(root) {
  'use strict';

  const Ringfall = root.Ringfall;
  const CFG = Ringfall.CONFIG;

  // Every space type is a plain data record plus onDiscover/onLand handlers.
  // ctx is supplied by the turn engine at landing-resolution time (see
  // js/systems/turnEngine.js for the full ctx contract). If onDiscover is
  // omitted, onLand is used for the first-time reveal too.
  //
  // weight: relative chance the board generator assigns this type to a
  //         non-junction tile. oneShot: effect only ever fires once (on
  //         discovery); later landings are flavor-only no-ops.
  const REGISTRY = [
    {
      id: 'junction',
      label: 'Junction',
      icon: '◆',
      color: '#e5e7eb',
      weight: 0, // never assigned by the random board generator
      oneShot: false,
      alwaysDiscovered: true,
      onLand(ctx) {
        ctx.log(`${ctx.player.name} stands at a junction.`);
      }
    },
    {
      id: 'neutral',
      label: 'Quiet Ground',
      icon: '·',
      color: '#4a5568',
      weight: 20,
      oneShot: false,
      onLand(ctx) {
        ctx.log(`${ctx.player.name} finds nothing but quiet ground.`);
      }
    },
    {
      id: 'itemCache',
      label: 'Supply Cache',
      icon: '🎒',
      color: '#3fd3ff',
      weight: 20,
      oneShot: true,
      async onDiscover(ctx) {
        const pool = ctx.rng.shuffle(Ringfall.Items.ALL).slice(0, 3);
        const options = pool.map((item) => ({
          id: item.id,
          label: `${item.icon} ${item.name}`,
          description: item.description
        }));
        options.push({ id: '__skip', label: 'Leave empty-handed', description: 'Take nothing.' });
        const choice = await ctx.choose(`${ctx.player.name} found a cache. Pick an item:`, options);
        if (choice !== '__skip') {
          ctx.addItem(ctx.player, choice);
          ctx.log(`${ctx.player.name} picks up ${Ringfall.Items.byId(choice).name}.`);
        } else {
          ctx.log(`${ctx.player.name} leaves the cache empty-handed.`);
        }
      }
    },
    {
      id: 'shrine',
      label: 'Shrine',
      icon: '❤',
      color: '#ff5c72',
      weight: 12,
      oneShot: false,
      onLand(ctx) {
        if (ctx.player.lives < ctx.player.maxLives) {
          ctx.heal(ctx.player, 1);
          ctx.log(`${ctx.player.name} rests at the shrine and recovers a heart.`);
        } else {
          ctx.log(`${ctx.player.name} finds the shrine has nothing left to give.`);
        }
      }
    },
    {
      id: 'relic',
      label: 'Relic',
      icon: '🔱',
      color: '#ffd93f',
      weight: 8,
      oneShot: true,
      async onDiscover(ctx) {
        const options = [
          { id: 'extra_heart', label: '❤ Vitality Boon', description: '+1 maximum life, fully healed.' },
          { id: 'lucky_reroll', label: '🎲 Lucky Charm', description: 'Once per match, reroll both dice.' },
          { id: 'mine_immunity', label: '🛡 Warded Step', description: 'Absorb your next hazard hit completely.' }
        ];
        const choice = await ctx.choose(`${ctx.player.name} uncovers a relic. Choose one:`, options);
        if (choice === 'extra_heart') {
          ctx.player.maxLives = Math.min(CFG.MAX_LIVES, ctx.player.maxLives + 1);
          ctx.heal(ctx.player, 1);
        } else if (choice === 'lucky_reroll') {
          ctx.player.rerollTokens += 1;
        } else if (choice === 'mine_immunity') {
          ctx.player.shields += 1;
        }
        ctx.log(`${ctx.player.name} claims a relic.`);
      }
    },
    {
      id: 'gauntlet',
      label: 'Gauntlet',
      icon: '⚔',
      color: '#ff8c3f',
      weight: 12,
      oneShot: false,
      async onLand(ctx) {
        const options = [
          { id: 'risk', label: 'Run the gauntlet', description: 'Roll 3 or less on 1d6 to gain a heart; fail and take 1 damage.' },
          { id: 'bank', label: 'Play it safe', description: 'Take a guaranteed minor supply, no risk.' }
        ];
        const choice = await ctx.choose(`${ctx.player.name} faces a gauntlet.`, options);
        if (choice === 'risk') {
          const roll = ctx.rng.rollDie(6);
          if (roll <= 3) {
            ctx.heal(ctx.player, 1);
            ctx.log(`${ctx.player.name} clears the gauntlet (rolled ${roll}) and gains a heart!`);
          } else {
            ctx.damage(ctx.player, 1, 'gauntlet');
            ctx.log(`${ctx.player.name} stumbles in the gauntlet (rolled ${roll}) and takes damage.`);
          }
        } else {
          const item = Ringfall.Items.randomCommon(ctx.rng);
          ctx.addItem(ctx.player, item.id);
          ctx.log(`${ctx.player.name} plays it safe and grabs a ${item.name}.`);
        }
      }
    },
    {
      id: 'volatile',
      label: 'Volatile Ground',
      icon: '✳',
      color: '#c76bff',
      weight: 10,
      oneShot: false,
      onLand(ctx) {
        const table = [
          {
            weight: 3,
            run: () => {
              ctx.heal(ctx.player, 1);
              ctx.log(`${ctx.player.name} catches a lucky updraft and heals.`);
            }
          },
          {
            weight: 3,
            run: () => {
              ctx.damage(ctx.player, 1, 'volatile');
              ctx.log(`${ctx.player.name} is caught in a volatile surge and takes damage.`);
            }
          },
          {
            weight: 2,
            run: () => {
              const dest = Ringfall.Board.computeThrowTarget(ctx.playerPos(ctx.player), ctx.rng.int(1, 2), 'forward');
              ctx.teleport(ctx.player, dest);
              ctx.log(`${ctx.player.name} is flung forward by the surge.`);
            }
          },
          {
            weight: 2,
            run: () => {
              if (ctx.player.items.length) {
                const oldId = ctx.player.items[0];
                ctx.removeItem(ctx.player, oldId);
                const newItem = Ringfall.Items.random(ctx.rng);
                ctx.addItem(ctx.player, newItem.id);
                ctx.log(`${ctx.player.name}'s pack sparks - ${Ringfall.Items.byId(oldId).name} scrambles into a ${newItem.name}.`);
              } else {
                ctx.log(`${ctx.player.name} feels a static charge but nothing happens.`);
              }
            }
          }
        ];
        ctx.rng.weightedPick(table).run();
      }
    },
    {
      id: 'landmine',
      label: 'Landmine',
      icon: '⚠',
      color: '#ff3f3f',
      weight: 8,
      oneShot: true,
      onDiscover(ctx) {
        ctx.damage(ctx.player, 1, 'landmine');
        ctx.log(`💥 ${ctx.player.name} triggers a hidden landmine!`);
      }
    },
    {
      id: 'curse',
      label: 'Cursed Ground',
      icon: '💀',
      color: '#7a4fff',
      weight: 5,
      oneShot: false,
      onLand(ctx) {
        ctx.player.curseTurns = (ctx.player.curseTurns || 0) + 2;
        ctx.log(`${ctx.player.name} is cursed! Dice are halved for 2 turns.`);
      }
    },
    {
      id: 'bountyDuel',
      label: 'Bounty Marker',
      icon: '🎯',
      color: '#ff5cb8',
      weight: 5,
      oneShot: false,
      async onLand(ctx) {
        const others = ctx.playersOnTile(ctx.tile).filter((p) => p.id !== ctx.player.id && p.lives > 0);
        if (!others.length) return;
        const target = others[0];
        const choice = await ctx.choose(`${ctx.player.name} corners ${target.name} at a bounty marker. Duel?`, [
          { id: 'duel', label: 'Duel', description: 'Both roll 1d6, loser takes 1 damage.' },
          { id: 'pass', label: 'Let it go', description: 'Walk away, no risk.' }
        ]);
        if (choice === 'duel') {
          const a = ctx.rng.rollDie(6);
          const b = ctx.rng.rollDie(6);
          ctx.log(`Duel! ${ctx.player.name} rolls ${a}, ${target.name} rolls ${b}.`);
          if (a === b) ctx.log('A tie - no damage.');
          else if (a > b) ctx.damage(target, 1, 'duel');
          else ctx.damage(ctx.player, 1, 'duel');
        }
      }
    }
  ];

  const byId = (id) => REGISTRY.find((t) => t.id === id);

  Ringfall.SpaceTypes = { REGISTRY, byId };
})(typeof window !== 'undefined' ? window : globalThis);
