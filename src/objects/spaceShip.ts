import {
    Color3,
    StandardMaterial,
    Vector3,
} from "#vendor/babylon";
import { Shape } from "../physics/figure";
import { Game } from "../game";
import { Color } from "../rendering/color";
import { Entity } from "./entity";

export class SpaceShip extends Entity {
    constructor(game: Game, position: Vector3) {
        super(game, "spaceShip", Shape.Cylinder, 0.5, position, {
            fall: false,
            height: 2,
        });

        const material = new StandardMaterial(`${this.name}.material`, this.scene);
        Color.set(material, new Color3(0.7, 0.7, 0.7));
        this.mesh.material = material;
    }

    override update(_: number): void {
        // 何もしない
    }
}
