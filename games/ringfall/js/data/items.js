(function initRingfallItems(root) {
  'use strict';

  const Ringfall = root.Ringfall;

  // Every item is a plain data record plus an apply(ctx, targetPos) handler.
  // ctx is supplied by the turn engine at throw-resolution time and exposes:
  //   ctx.player, ctx.match, ctx.rng, ctx.log(msg)
  //   ctx.tileAt(pos), ctx.playerAt(pos), ctx.playerPos(player)
  //   ctx.damage(player, amount, reason), ctx.heal(player, amount)
  //   ctx.teleport(player, pos), ctx.revealTile(tile)
  const ALL = [
    {
      id: 'dagger',
      name: 'Dagger',
      icon: '🗡',
      description: '1 damage to whoever stands on the target tile.',
      throwRule: 'either',
      rarity: 'common',
      apply(ctx, targetPos) {
        const occupant = ctx.playerAt(targetPos);
        if (occupant) {
          ctx.damage(occupant, 1, 'dagger');
          ctx.log(`${ctx.player.name}'s dagger strikes ${occupant.name}!`);
        } else {
          ctx.log(`${ctx.player.name}'s dagger sails into empty space.`);
        }
      }
    },
    {
      id: 'bomb',
      name: 'Bomb',
      icon: '💣',
      description: '1 damage and force-reveals the target tile.',
      throwRule: 'either',
      rarity: 'uncommon',
      apply(ctx, targetPos) {
        const tile = ctx.tileAt(targetPos);
        const occupant = ctx.playerAt(targetPos);
        if (occupant) ctx.damage(occupant, 1, 'bomb');
        if (!tile.discovered) ctx.revealTile(tile);
        ctx.log(`${ctx.player.name} detonates a bomb at ${tile.key}${occupant ? `, hitting ${occupant.name}` : ''}.`);
      }
    },
    {
      id: 'net',
      name: 'Net',
      icon: '🕸',
      description: "Target player skips their next movement.",
      throwRule: 'either',
      rarity: 'common',
      apply(ctx, targetPos) {
        const occupant = ctx.playerAt(targetPos);
        if (occupant) {
          occupant.skipNextMove = true;
          ctx.log(`${ctx.player.name} nets ${occupant.name} - they'll be stuck next turn!`);
        } else {
          ctx.log('The net catches nothing but air.');
        }
      }
    },
    {
      id: 'swap_charm',
      name: 'Swap Charm',
      icon: '🔄',
      description: "Teleport-swap positions with the target tile's occupant.",
      throwRule: 'either',
      rarity: 'uncommon',
      apply(ctx, targetPos) {
        const occupant = ctx.playerAt(targetPos);
        if (occupant) {
          const myPos = ctx.playerPos(ctx.player);
          ctx.teleport(ctx.player, targetPos);
          ctx.teleport(occupant, myPos);
          ctx.log(`${ctx.player.name} swaps places with ${occupant.name}!`);
        } else {
          ctx.log('No one to swap with there.');
        }
      }
    },
    {
      id: 'decoy',
      name: 'Decoy Marker',
      icon: '🎭',
      description: 'Marks a tile as a fake hazard - pure bluff, no real effect.',
      throwRule: 'either',
      rarity: 'common',
      apply(ctx, targetPos) {
        const tile = ctx.tileAt(targetPos);
        tile.decoy = true;
        ctx.log(`${ctx.player.name} plants a decoy marker at ${tile.key}.`);
      }
    },
    {
      id: 'mine_kit',
      name: 'Mine Kit',
      icon: '⚠',
      description: 'Seeds a real hidden mine onto the target tile.',
      throwRule: 'either',
      rarity: 'rare',
      apply(ctx, targetPos) {
        const tile = ctx.tileAt(targetPos);
        tile.type = 'landmine';
        tile.discovered = false;
        tile.spent = false;
        ctx.log(`${ctx.player.name} secretly seeds a mine at ${tile.key}.`);
      }
    },
    {
      id: 'ward',
      name: 'Ward',
      icon: '🛡',
      description: 'Grants a shield that absorbs your next hazard hit.',
      throwRule: 'forward',
      rarity: 'uncommon',
      apply(ctx, _targetPos) {
        ctx.player.shields += 1;
        ctx.log(`${ctx.player.name} conjures a ward.`);
      }
    }
  ];

  const byId = (id) => ALL.find((item) => item.id === id);
  const random = (rng) => rng.pick(ALL);
  const randomCommon = (rng) => rng.pick(ALL.filter((item) => item.rarity === 'common'));

  Ringfall.Items = { ALL, byId, random, randomCommon };
})(typeof window !== 'undefined' ? window : globalThis);
