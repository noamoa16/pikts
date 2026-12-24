import {
    Color3,
    CreateCylinder,
    CreateSphere,
    Mesh,
    Scene,
    StandardMaterial,
    Vector3,
} from "#vendor/babylon";
import { getGlowLayer } from "../../../rendering/glowLayer";
import { Minion } from "../minion";

const FLOWER_PETAL_COUNT = 8;

export enum PlantState {
    leaf = "leaf",
    flower = "flower",
}

/** Minion の頭頂部に付ける、当たり判定のない植物パーツ */
export class Plant {
    private readonly leaf: Mesh;
    private readonly flowerRoot: Mesh;
    private readonly scale: number;
    private readonly leafRoot: Vector3;
    private readonly leafMaterial: StandardMaterial;
    private readonly flowerMaterial: StandardMaterial;
    private readonly stemMaterial: StandardMaterial;
    private readonly veinMaterial: StandardMaterial;
    private readonly glowMaterial: StandardMaterial;
    private currentState = PlantState.leaf;
    private burning = false;

    public get state(): PlantState { return this.currentState; }

    constructor(scene: Scene, minion: Minion) {
        // 指定形状の高さ 2 を Minion の直径に合わせて縮小する。
        const scale = minion.size / 2;
        const root = new Vector3(0, 0, minion.size / 2);
        this.scale = scale;
        this.leafRoot = root;

        const stem = CreateCylinder(
            `${minion.name}.plant.stem`,
            {
                height: scale,
                diameter: 2 * Math.sqrt(0.125) * scale,
                tessellation: 16,
            },
            scene,
        );
        stem.parent = minion.mesh;
        stem.position = root.add(new Vector3(0, 0, scale / 2));
        stem.rotation.x = Math.PI / 2;
        stem.isPickable = false;
        stem.checkCollisions = false;
        this.stemMaterial = this.createMaterial(
            scene,
            `${minion.name}.plant.stem.material`,
            new Color3(0.12, 0.55, 0.12),
        );
        stem.material = this.stemMaterial;

        // 楕円形の葉を球体で表現する。
        this.leaf = CreateSphere(
            `${minion.name}.plant.leaf`,
            { diameter: 2 },
            scene,
        );
        this.leaf.parent = minion.mesh;
        this.leaf.position = root.add(new Vector3(0, 0, scale * 2.75));
        this.leaf.scaling = new Vector3(scale * 0.125, scale * 0.625, scale * 0.75);
        this.leaf.isPickable = false;
        this.leaf.checkCollisions = false;
        this.leafMaterial = this.createMaterial(
            scene,
            `${minion.name}.plant.leaf.material`,
            new Color3(0.2, 0.75, 0.2),
        );
        this.leaf.material = this.leafMaterial;

        // 円柱の花弁を8枚並べる
        this.flowerRoot = new Mesh(`${minion.name}.plant.flower`, scene);
        this.flowerRoot.parent = minion.mesh;
        this.flowerRoot.position = root.add(new Vector3(0, 0, scale * 2.2));
        this.flowerRoot.rotation.x = -Math.PI / 2;
        this.flowerRoot.setEnabled(false);
        this.flowerMaterial = this.createMaterial(
            scene,
            `${minion.name}.plant.flower.material`,
            Color3.White(),
        );
        const petalSpread = scale * 0.8;
        const petalHeight = scale * 0.5;
        const petalRadius = scale * 1.2 * Math.sin(Math.PI / FLOWER_PETAL_COUNT);
        const theta = 2 * Math.PI / FLOWER_PETAL_COUNT;
        for (let k = 0; k < FLOWER_PETAL_COUNT; k++) {
            const angle = k * theta;
            const petal = CreateCylinder(
                `${minion.name}.plant.flower.petal.${k}`,
                { height: petalHeight, diameter: petalRadius * 2 },
                scene,
            );
            petal.parent = this.flowerRoot;
            petal.position = new Vector3(
                petalSpread * Math.cos(angle),
                0,
                petalSpread * Math.sin(angle),
            );
            petal.rotation.x = -Math.PI / 2;
            petal.material = this.flowerMaterial;
            petal.isPickable = false;
            petal.checkCollisions = false;
        }

        const glow = CreateSphere(
            `${minion.name}.plant.glow`,
            { diameter: 2, segments: 16 },
            scene,
        );
        glow.parent = minion.mesh;
        glow.position = root.add(new Vector3(0, 0, scale * 1.1));
        glow.scaling = new Vector3(scale * 2.2, scale * 1.2, scale * 2.2);
        glow.isPickable = false;
        glow.checkCollisions = false;
        this.glowMaterial = new StandardMaterial(`${minion.name}.plant.glow.material`, scene);
        this.glowMaterial.disableLighting = true;
        this.glowMaterial.backFaceCulling = false;
        this.glowMaterial.alpha = 0;
        glow.material = this.glowMaterial;
        getGlowLayer(scene).addIncludedOnlyMesh(glow);

        const vein = CreateCylinder(
            `${minion.name}.plant.vein`,
            {
                height: scale,
                diameter: scale * 0.04,
                tessellation: 8,
            },
            scene,
        );
        vein.parent = minion.mesh;
        vein.position = root.add(new Vector3(0, 0, scale * 1.5));
        vein.rotation.x = Math.PI / 2;
        vein.isPickable = false;
        vein.checkCollisions = false;
        this.veinMaterial = this.createMaterial(
            scene,
            `${minion.name}.plant.vein.material`,
            new Color3(0.02, 0.25, 0.04),
        );
        vein.material = this.veinMaterial;
    }

    public setBuriedGlow(color: Color3 | null): void {
        this.leafMaterial.emissiveColor = color
            ? color.scale(0.6)
            : new Color3(0, 0, 0);
        this.glowMaterial.diffuseColor = color ?? new Color3(0, 0, 0);
        this.glowMaterial.emissiveColor = color ?? new Color3(0, 0, 0);
        this.glowMaterial.alpha = color ? 0.18 : 0;
    }

    public setBurning(burning: boolean): void {
        this.burning = burning;
        this.updatePlantColors();
    }

    public becomeFlower(): void {
        this.currentState = PlantState.flower;
        this.updatePlantColors();
    }

    private updatePlantColors(): void {
        const flowering = this.currentState === PlantState.flower;
        this.leaf.scaling = flowering
            ? new Vector3(this.scale * 0.2, this.scale * 0.2, this.scale * 0.2)
            : new Vector3(this.scale * 0.125, this.scale * 0.625, this.scale * 0.75);
        this.leaf.position = this.leafRoot.add(new Vector3(
            0,
            0,
            this.scale * (flowering ? 2.2 : 2.75),
        ));
        this.flowerRoot.setEnabled(flowering);
        this.leafMaterial.diffuseColor = this.burning
            ? new Color3(1, 0, 0)
            : flowering
                ? new Color3(1, 1, 1)
                : new Color3(0.2, 0.75, 0.2);
        this.flowerMaterial.diffuseColor = this.burning
            ? new Color3(1, 0, 0)
            : Color3.White();
        this.stemMaterial.diffuseColor = this.burning
            ? new Color3(0.65, 0.04, 0.04)
            : new Color3(0.12, 0.55, 0.12);
        this.veinMaterial.diffuseColor = this.burning
            ? new Color3(0.35, 0.02, 0.02)
            : new Color3(0.02, 0.25, 0.04);
    }

    private createMaterial(scene: Scene, name: string, color: Color3): StandardMaterial {
        const material = new StandardMaterial(name, scene);
        material.diffuseColor = color;
        material.backFaceCulling = false;
        return material;
    }
}
