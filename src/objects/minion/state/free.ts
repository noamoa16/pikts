import { Minion } from "../minion";
import { calcCarriableApproachMoveVector, calcEnemyApproachMoveVector } from "../movement/movement";
import type { MinionStateUpdateActions } from "./actions";

export function updateFreeState(
    minion: Minion,
    deltaSeconds: number,
    actions: MinionStateUpdateActions,
): void {
    const disbandTarget = minion.getDisbandTarget();
    const disbandMoveTime = minion.takeDisbandMoveTime(deltaSeconds);
    const nearbyCarriables = actions.getNearbyCarriables(Minion.FREE_SEARCH_DISTANCE);
    const nearbyEnemies = actions.getNearbyEnemies(Minion.FREE_SEARCH_DISTANCE);
    const carriableDistances = nearbyCarriables.map(carriable => ({
        target: carriable,
        distance: minion.distanceToSurface(carriable),
    }));
    const enemyDistances = nearbyEnemies.map(enemy => ({
        target: enemy,
        distance: minion.distanceToSurface(enemy),
    }));
    const carriableInRange = carriableDistances.find(candidate =>
        candidate.distance <= Minion.FREE_PICKUP_DISTANCE,
    );
    const enemyInRange = enemyDistances.find(candidate =>
        candidate.distance <= Minion.FREE_PICKUP_DISTANCE,
    );

    if (
        enemyInRange
        && enemyInRange.distance < (carriableInRange?.distance ?? Infinity)
        && actions.tryBecomeAttacking(enemyInRange.target)
    ) {
        minion.clearDisbandMovement();
        actions.stopSelfMovement();
        actions.setCollisionsEnabled(true);
        return;
    }
    if (carriableInRange && actions.tryBecomeCarrying(carriableInRange.target)) {
        minion.clearDisbandMovement();
        actions.stopSelfMovement();
        actions.setCollisionsEnabled(true);
        return;
    }

    if (disbandTarget && disbandMoveTime > 0) {
        actions.stopSelfMovement();
        actions.moveFor(calcCarriableApproachMoveVector(
            minion.position,
            disbandTarget,
            minion.speed,
            disbandMoveTime,
            0,
        ), undefined, true);
        actions.setCollisionsEnabled(true);
        return;
    }

    const carriableTarget = carriableDistances[0];
    const enemyTarget = enemyDistances[0];
    if (enemyTarget && (!carriableTarget || enemyTarget.distance < carriableTarget.distance)) {
        actions.stopSelfMovement();
        actions.moveFor(calcEnemyApproachMoveVector(
            minion.position,
            enemyTarget.target.position,
            minion.speed,
            deltaSeconds,
            enemyTarget.target.size / 2
                + minion.size / 2
                + Minion.FREE_PICKUP_DISTANCE / 2,
        ));
        actions.setCollisionsEnabled(true);
        return;
    }
    if (carriableTarget) {
        actions.stopSelfMovement();
        actions.moveFor(calcCarriableApproachMoveVector(
            minion.position,
            carriableTarget.target.position,
            minion.speed,
            deltaSeconds,
            carriableTarget.target.size / 2
                + minion.size / 2
                + Minion.FREE_PICKUP_DISTANCE / 2,
        ));
    } else {
        actions.stopSelfMovement();
        actions.separateFromOverlappingEntities(deltaSeconds);
    }
    actions.setCollisionsEnabled(true);
}
