import { Quaternion, Vector3 } from "#vendor/babylon";

export class MinionRotation {
    private rotationBeforeThrow: { x: number; y: number; z: number } | null = null;

    public beginThrow(rotation: Vector3): void {
        this.rotationBeforeThrow = { x: rotation.x, y: rotation.y, z: rotation.z };
    }

    public finishThrow(rotation: Vector3): void {
        if (!this.rotationBeforeThrow) return;
        rotation.x = this.rotationBeforeThrow.x;
        rotation.y = this.rotationBeforeThrow.y;
        rotation.z = this.rotationBeforeThrow.z;
        this.rotationBeforeThrow = null;
    }

    /** 投擲中に回転する */
    public updateThrown(rotation: Vector3, displacement: Vector3, size: number): void {
        const radius = size / 2;
        if (radius <= 0) return;

        const horizontalDisplacement = new Vector3(displacement.x, displacement.y, 0);
        const distance = horizontalDisplacement.length();
        if (distance === 0) return;

        const rotationRate = 0.015;
        const rotationAxis = new Vector3(
            -horizontalDisplacement.y / distance,
            horizontalDisplacement.x / distance,
            0,
        );
        const currentRotation = Quaternion.FromEulerVector(rotation);
        const rotationStep = Quaternion.RotationAxis(rotationAxis, rotationRate / radius);
        const nextRotation = rotationStep.multiply(currentRotation).toEulerAngles();
        rotation.x = nextRotation.x;
        rotation.y = nextRotation.y;
        rotation.z = nextRotation.z;
        // displacement.{x,y} を π/2 回転している
    }
}
