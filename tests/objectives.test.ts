import {describe, expect, it} from 'vitest';
import {GameEvents} from '../src/core/GameEvents';
import {ObjectiveRegistry, createDefaultRegistry} from '../src/objectives/ObjectiveRegistry';
import {ObjectiveRuntime} from '../src/objectives/ObjectiveRuntime';
import {ObjectiveSet} from '../src/objectives/ObjectiveSet';

const kill = (events: GameEvents, type = 'rifleman') => events.emit('enemyDefeated', {id: 'x', enemyType: type, x: 0, z: 0});

describe('eliminate_all_enemies', () => {
  it('requires the room enemy count and completes on the last kill', () => {
    const ev = new GameEvents();
    const done: string[] = [];
    ev.on('objectiveCompleted', (e) => done.push(e.id));
    const o = new ObjectiveRuntime({id: 'clear', type: 'eliminate_all_enemies'}, {enemyCount: 3}, ev);
    expect(o.state.requiredProgress).toBe(3);
    kill(ev);
    kill(ev);
    expect(o.state.currentProgress).toBe(2);
    expect(o.state.completed).toBe(false);
    kill(ev);
    expect(o.state.completed).toBe(true);
    expect(done).toEqual(['clear']);
  });

  it('does not over-count or re-complete', () => {
    const ev = new GameEvents();
    let completions = 0;
    ev.on('objectiveCompleted', () => completions++);
    const o = new ObjectiveRuntime({id: 'c', type: 'eliminate_all_enemies'}, {enemyCount: 1}, ev);
    kill(ev);
    kill(ev);
    expect(o.state.currentProgress).toBe(1);
    expect(completions).toBe(1);
  });

  it('is already complete with zero enemies and honours a type filter', () => {
    const ev = new GameEvents();
    expect(new ObjectiveRuntime({id: 'a', type: 'eliminate_all_enemies'}, {enemyCount: 0}, ev).state.completed).toBe(true);
    const f = new ObjectiveRuntime({id: 'b', type: 'eliminate_all_enemies', target: 'assault'}, {enemyCount: 1}, ev);
    kill(ev, 'rifleman');
    expect(f.state.currentProgress).toBe(0);
    kill(ev, 'assault');
    expect(f.state.completed).toBe(true);
  });
});

describe('collect_item', () => {
  it('advances only for the matching item and needs `required` pickups', () => {
    const ev = new GameEvents();
    const o = new ObjectiveRuntime({id: 'drive', type: 'collect_item', target: 'encrypted_drive', required: 2}, {enemyCount: 0}, ev);
    ev.emit('itemCollected', {id: 'medkit', x: 0, z: 0});
    expect(o.state.currentProgress).toBe(0);
    ev.emit('itemCollected', {id: 'encrypted_drive', x: 0, z: 0});
    expect(o.state.completed).toBe(false);
    ev.emit('itemCollected', {id: 'encrypted_drive', x: 0, z: 0});
    expect(o.state.completed).toBe(true);
  });

  it('ignores other event types', () => {
    const ev = new GameEvents();
    const o = new ObjectiveRuntime({id: 'd', type: 'collect_item', target: 'k'}, {enemyCount: 0}, ev);
    kill(ev);
    ev.emit('targetDestroyed', {id: 'k', x: 0, z: 0});
    expect(o.state.currentProgress).toBe(0);
  });
});

describe('destroy_target', () => {
  it('completes when the named target is destroyed', () => {
    const ev = new GameEvents();
    const o = new ObjectiveRuntime({id: 'kill', type: 'destroy_target', target: 'server_terminal'}, {enemyCount: 0}, ev);
    ev.emit('targetDestroyed', {id: 'cache', x: 0, z: 0});
    expect(o.state.completed).toBe(false);
    ev.emit('targetDestroyed', {id: 'server_terminal', x: 0, z: 0});
    expect(o.state.completed).toBe(true);
    expect(o.state.currentProgress).toBe(o.state.requiredProgress);
  });
});

describe('registry and sets', () => {
  it('dispose unsubscribes', () => {
    const ev = new GameEvents();
    const o = new ObjectiveRuntime({id: 'c', type: 'eliminate_all_enemies'}, {enemyCount: 2}, ev);
    o.dispose();
    kill(ev);
    expect(o.state.currentProgress).toBe(0);
  });

  it('throws for an unregistered type', () => {
    expect(() => new ObjectiveRuntime({id: 'c', type: 'collect_item'}, {enemyCount: 0}, new GameEvents(), new ObjectiveRegistry())).toThrow(/No objective handler/);
    expect(createDefaultRegistry().has('destroy_target')).toBe(true);
  });

  it('ObjectiveSet ignores optional objectives for completion', () => {
    const ev = new GameEvents();
    const set = new ObjectiveSet(
      [
        {id: 'a', type: 'eliminate_all_enemies'},
        {id: 'b', type: 'collect_item', target: 'bonus', optional: true},
      ],
      {enemyCount: 1},
      ev,
    );
    expect(set.requiredComplete).toBe(false);
    kill(ev);
    expect(set.requiredComplete).toBe(true);
  });
});
