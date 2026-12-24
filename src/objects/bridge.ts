import {
    Color3,
    StandardMaterial,
    Vector3,
} from "#vendor/babylon";
import { Dir4, Figure, RectangularPrism, Shape } from "../physics/figure";
import { Game } from "../game";
import { Color } from "../rendering/color";
import { Entity } from "./entity";

const BRIDGE_SIZE = 0.5;

export class Bridge extends Entity {
    constructor(game: Game, position: Vector3, private readonly direction: Dir4) {
        super(game, "bridge", Shape.Cylinder, BRIDGE_SIZE, position, {
            fall: false,
            height: BRIDGE_SIZE * 2,
        });

        // The cylinder's axis follows the long side of the bridge.
        this.mesh.rotation = direction === Dir4.Left || direction === Dir4.Right
            ? Vector3.Zero()
            : new Vector3(0, 0, Math.PI / 2);

        const material = new StandardMaterial(`${this.name}.material`, this.scene);
        material.backFaceCulling = false;
        Color.set(material, new Color3(0.45, 0.25, 0.1));
        this.mesh.material = material;
    }

    public override get figure(): Figure {
        const edgeLengths = this.direction === Dir4.Left || this.direction === Dir4.Right
            ? new Vector3(this.size, this.size * 4, this.size)
            : new Vector3(this.size * 4, this.size, this.size);
        return new RectangularPrism(this.position, edgeLengths);
    }

    public override update(_: number): void {
        // 何もしない
    }
}
