import { Color3, CreateTorus, Scene, StandardMaterial, Vector2, Vector3 } from "#vendor/babylon";
import { atan, normalizeAngle, rotate2D, toVector2, toVector3 } from "../../../core/math";
import type { Game } from "../../../game";
import { Block } from "../../block";
import { Slope as SlopeEntity } from "../../slope";
import { RectangularPrism, Slope as SlopeFigure, Sphere } from "../../../physics/figure";
import { Sphere2RectPrism } from "../../../physics/figureImpl/sphere2RectPrism";
import { Sphere2Slope } from "../../../physics/figureImpl/sphere2Slope";
import { Color } from "../../../rendering/color";
import { Player } from "../player";

export class Cursor {
    public readonly mesh;
    public static readonly CURSOR_DISTANCE = 2.5;
    public static readonly CURSOR_SPEED = 8.0;
    private static readonly MAX_LIFT = 1;

    constructor(
        scene: Scene,
        private readonly game: Game,
        private readonly player: Player
    ){
        this.mesh = CreateTorus(
            `${this.player.name}.cursor`,
            {
                diameter: this.player.size,
                thickness: this.player.size / 12,
                tessellation: 16,
            }
        );
        this.mesh.parent = this.player.mesh;
        this.mesh.position = new Vector3(Cursor.CURSOR_DISTANCE, 0, 0);
        this.mesh.rotation = new Vector3(Math.PI / 2, 0, 0);
        const cursorMaterial = new StandardMaterial(`${this.player.name}.cursor.material`, scene);
        cursorMaterial.backFaceCulling = false;
        Color.set(cursorMaterial, new Color3(0.9, 0.4, 0.7), {
            metallicity: 0.1,
            luminance: 0.25,
        });
        this.mesh.material = cursorMaterial;

        this._unrotatedPosition = rotate2D(toVector2(this.mesh.position), this.player.rotation.z);
    }
    public getAbsolutePosition(): Vector3 {
        return this.mesh.getAbsolutePosition();
    }

    // プレイヤーの回転を無視した位置
    private _unrotatedPosition: Vector2;
    public get unrotatedPosition(): Vector2{
        return this._unrotatedPosition;
    }
    private set unrotatedPosition(value: Vector2){
        this._unrotatedPosition = value;
        this.updateMeshPosition();
    }
    public update(){
        this.updateMeshPosition();
    }
    private updateMeshPosition(){
        if(
            this.unrotatedPosition.lengthSquared()
                > Cursor.CURSOR_DISTANCE * Cursor.CURSOR_DISTANCE
        ){
            this.unrotatedPosition.scaleInPlace(Cursor.CURSOR_DISTANCE / this.unrotatedPosition.length());
        }
        const localPosition = rotate2D(this.unrotatedPosition, -this.player.rotation.z);
        const cursorCenter = this.player.position.add(toVector3(this.unrotatedPosition));
        const cursorRadius = this.player.size / 2 + this.player.size / 24;
        const cursorFigure = new Sphere(cursorCenter, cursorRadius);
        let lift = 0;

        for (const object of this.game.objects) {
            if (object instanceof Block) {
                const figure = object.figure;
                if (figure instanceof RectangularPrism) {
                    lift = Math.max(
                        lift,
                        new Sphere2RectPrism(cursorFigure, figure).resolveOverlapUpDistance(),
                    );
                }
            } else if (object instanceof SlopeEntity) {
                const figure = object.figure;
                if (figure instanceof SlopeFigure) {
                    lift = Math.max(
                        lift,
                        new Sphere2Slope(cursorFigure, figure).resolveOverlapUpDistance(),
                    );
                }
            }
            if (lift >= Cursor.MAX_LIFT) {
                lift = Cursor.MAX_LIFT;
                break;
            }
        }

        this.mesh.position = toVector3(localPosition, lift);
    }
    public moveFor(dir: Vector2, deltaSeconds: number){
        if(dir.lengthSquared() === 0) return;
        const scaledDir = dir.normalize().scale(deltaSeconds * Cursor.CURSOR_SPEED);
        let added = this.unrotatedPosition.add(scaledDir);

        // 範囲外に出そうな場合は角度を動かす
        if(added.lengthSquared()
            > Cursor.CURSOR_DISTANCE * Cursor.CURSOR_DISTANCE
        ){
            added.scaleInPlace(Cursor.CURSOR_DISTANCE / added.length());
            const diffThera = normalizeAngle(atan(scaledDir) - atan(added));
            const theta = scaledDir.length() / Cursor.CURSOR_DISTANCE;
            if(diffThera > 0){
                added = rotate2D(added, Math.min(theta, diffThera));
            }
            else{
                added = rotate2D(added, Math.max(-theta, diffThera));
            }
        }

        this.unrotatedPosition = added;
    }
}
