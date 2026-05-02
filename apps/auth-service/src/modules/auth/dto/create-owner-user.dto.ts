export class CreateOwnerUserDto {
  tenantId!: string;
  email!: string;
  password!: string;
  fullName!: string;
  idempotencyKey!: string;
}
