import type { Vector3 } from "#vendor/babylon";
import type { Carriable } from "../../carriable/carriable";
import type { Enemy } from "../../enemy/enemy";
import type { Entity } from "../../entity";
import type { Minion } from "../minion";

export type MinionStateUpdateActions = {
    moveFor(
        direction: Vector3,
        ignoredEntities?: readonly Entity[],
        prioritizeMinionMovement?: boolean,
    ): void;
    getFollowingMinions(): Minion[];
    separateFromOverlappingEntities(deltaSeconds: number): void;
    updateHeldPosition(): void;
    isThrownLanded(): boolean;
    finishThrow(): void;
    setCollisionsEnabled(enabled: boolean): void;
    getNearbyCarriables(maxDistance: number): Carriable[];
    getNearbyEnemies(maxDistance: number): Enemy[];
    tryBecomeCarrying(carriable: Carriable): boolean;
    tryBecomeAttacking(enemy: Enemy): boolean;
    damageAttackTarget(): void;
    stopAttacking(): void;
    stopCarrying(): void;
    stopSelfMovement(): void;
    stopMovement(): void;
    updateBurning(deltaSeconds: number): void;
    updateDrowning(deltaSeconds: number): void;
};
