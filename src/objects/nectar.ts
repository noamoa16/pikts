import { Color3, StandardMaterial, Vector3 } from "#vendor/babylon";
import { Game } from "../game";
import { Shape } from "../physics/figure";
import { Entity } from "./entity";

/** 大地のエキス */
export class Nectar extends Entity {
    public static readonly DISAPPEAR_DURATION_SECONDS = 4;

    private consumedElapsedSeconds: number | null = null;

    constructor(game: Game, position: Vector3) {
        super(game, "nectar", Shape.Cylinder, 0.25, position, {
            fall: false,
            height: 1 / 16,
        });
        this.checkCollisions = false;
        this.collisionEventsEnabled = true;

        const material = new StandardMaterial("nectar.material", this.scene);
        material.diffuseColor = new Color3(1, 0.88, 0.2);
        material.specularColor = new Color3(1, 0.96, 0.65);
        material.backFaceCulling = false;
        this.mesh.material = material;
    }

    /** Minion が初めて触れたときに消滅までの時間を開始する。 */
    public consume(): void {
        if (this.consumedElapsedSeconds === null) this.consumedElapsedSeconds = 0;
    }

    override update(deltaSeconds: number): void {
        if (this.consumedElapsedSeconds === null) return;

        this.consumedElapsedSeconds += deltaSeconds;
        const remaining = Math.max(
            0,
            1 - this.consumedElapsedSeconds / Nectar.DISAPPEAR_DURATION_SECONDS,
        );
        this.mesh.scaling.x = remaining;
        this.mesh.scaling.z = remaining;

        if (remaining === 0) this.remove();
    }
}
