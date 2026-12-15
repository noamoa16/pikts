import { Color3, CreateCylinder, CreateSphere, Mesh, Scene, StandardMaterial, Vector3 } from "#vendor/babylon";
import { clamp } from "../../../core/math";
import { Color } from "../../../rendering/color";
import { Onion } from "../onion";

const FLOWER_PETAL_COUNT = 8;
const FLOWER_ANGULAR_ACCELERATION = 3.0;
const FLOWER_MAX_ANGULAR_VELOCITY = 2 * Math.PI;

export class Base {
    private readonly flowerRoot: Mesh;
    private angularAcceleration = 0;
    private angularVelocity = 0;

    constructor(scene: Scene, onion: Onion, color: Color3){
        const base = CreateSphere(
            `${onion.name}.base`,
            { diameter: onion.size / 4 },
            scene,
        );
        base.parent = onion.partsMesh;
        base.position = new Vector3(0, 0, onion.size * 3 / 16);
        const baseMaterial = new StandardMaterial(`${onion.name}.base.material`, scene);
        baseMaterial.backFaceCulling = false;
        Color.set(baseMaterial, color, {
            metallicity: 0.1,
            luminance: 0.2,
        });
        base.material = baseMaterial;

        // Minion の plant にある花と同じ円柱の花弁を、ベース球の上に配置する。
        const flowerScale = onion.size / 12;
        this.flowerRoot = new Mesh(`${onion.name}.flower`, scene);
        this.flowerRoot.parent = onion.partsMesh;
        this.flowerRoot.position = new Vector3(0, 0, onion.size * 5 / 16);
        this.flowerRoot.isPickable = false;
        this.flowerRoot.checkCollisions = false;
        const flowerMaterial = new StandardMaterial(`${onion.name}.flower.material`, scene);
        flowerMaterial.diffuseColor = Color3.White();
        flowerMaterial.backFaceCulling = false;
        const petalSpread = flowerScale;
        const petalHeight = flowerScale * 0.5;
        const petalRadius = flowerScale * Math.sin(Math.PI / FLOWER_PETAL_COUNT);
        const theta = 2 * Math.PI / FLOWER_PETAL_COUNT;
        for (let k = 0; k < FLOWER_PETAL_COUNT; k++) {
            const angle = k * theta;
            const petal = CreateCylinder(
                `${onion.name}.flower.petal.${k}`,
                { height: petalHeight, diameter: petalRadius * 2 },
                scene,
            );
            petal.parent = this.flowerRoot;
            petal.position = new Vector3(
                petalSpread * Math.cos(angle),
                petalSpread * Math.sin(angle),
                0,
            );
            petal.rotation.x = Math.PI / 2;
            petal.material = flowerMaterial;
            petal.isPickable = false;
            petal.checkCollisions = false;
        }
    }

    public update(deltaSeconds: number, spawningSeedMinions: boolean): void {
        if (spawningSeedMinions) {
            this.angularAcceleration = FLOWER_ANGULAR_ACCELERATION;
        } else {
            this.angularAcceleration = -FLOWER_ANGULAR_ACCELERATION;
        }
        this.angularVelocity = clamp(
            this.angularVelocity + this.angularAcceleration * deltaSeconds,
            0,
            FLOWER_MAX_ANGULAR_VELOCITY,
        )
        this.flowerRoot.rotation.z -= this.angularVelocity * deltaSeconds;
    }
}
