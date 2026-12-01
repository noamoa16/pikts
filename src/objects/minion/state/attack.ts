import { Vector3 } from "#vendor/babylon";
import { Minion } from "../minion";
import { calcEnemyApproachMoveVector } from "../movement/movement";
import type { MinionStateUpdateActions } from "./actions";

export function updateAttackState(
    minion: Minion,
    deltaSeconds: number,
    actions: MinionStateUpdateActions,
): void {
    actions.stopMovement();
    const enemy = minion.attackTarget;
    if (!enemy || !enemy.isAlive) {
        actions.stopAttacking();
        actions.setCollisionsEnabled(true);
        return;
    }

    const stoppingDistance = enemy.size / 2 + minion.size / 2 + 1 / 32;
    const angle = (minion.id * 2.399963229728653) % (Math.PI * 2);
    const targetPosition = new Vector3(
        enemy.position.x + Math.cos(angle) * stoppingDistance,
        enemy.position.y + Math.sin(angle) * stoppingDistance,
        enemy.position.z,
    );
    const move = calcEnemyApproachMoveVector(
        minion.position,
        targetPosition,
        minion.speed,
        deltaSeconds,
        0,
    );
    actions.moveFor(move, [enemy]);
    minion.updateAttack(deltaSeconds, actions.damageAttackTarget);
    actions.setCollisionsEnabled(true);
}
