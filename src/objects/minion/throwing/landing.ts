import { Shape } from "../../../physics/figure";
import type { Enemy } from "../../enemy/enemy";
import type { Vector3 } from "#vendor/babylon";

export class MinionThrowLanding {
    private previousPosition: Vector3 | null = null;
    private currentPosition: Vector3 | null = null;
    private wasDescending = false;

    public beginUpdate(): void {
        this.previousPosition = null;
        this.currentPosition = null;
        this.wasDescending = false;
    }

    public recordPhysicsUpdate(
        previousPosition: Vector3,
        currentPosition: Vector3,
        wasDescending: boolean,
    ): void {
        this.previousPosition = previousPosition;
        this.currentPosition = currentPosition;
        this.wasDescending = wasDescending;
    }

    /** 直近の投擲更新で Enemy の上面に着地したかを判定する。 */
    public wasThrownOntoTopOf(enemy: Enemy, minionSize: number): boolean {
        const previousPosition = this.previousPosition;
        const currentPosition = this.currentPosition;
        if (!previousPosition || !currentPosition || !this.wasDescending) return false;

        if (enemy.shape === Shape.Sphere) {
            return currentPosition.z >= enemy.position.z;
        }

        const enemyTop = enemy.topPosition.z;
        const previousBottom = previousPosition.z - minionSize / 2;
        const currentBottom = currentPosition.z - minionSize / 2;
        const tolerance = 1e-4;
        return previousBottom >= enemyTop - tolerance
            && currentBottom <= enemyTop + tolerance;
    }
}
