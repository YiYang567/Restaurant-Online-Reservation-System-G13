import { ok, err, type Result } from "./result.js";
import { PartySize } from "../domain/party-size.js";

export const TABLE_DESCRIPTION_MAX_LENGTH = 200;

export interface TableFieldsInput {
  readonly capacity: number;
  readonly description?: string;
  readonly active?: boolean;
}

export interface ValidTableFields {
  readonly capacity: number;
  readonly description: string;
  readonly active: boolean;
}

export function validateTableFields(
  input: TableFieldsInput,
): Result<ValidTableFields, string[]> {
  const errors: string[] = [];

  if (
    !Number.isInteger(input.capacity) ||
    input.capacity < 1 ||
    input.capacity > PartySize.MAX
  ) {
    errors.push(
      `Capacity must be a whole number between 1 and ${PartySize.MAX}`,
    );
  }

  const description = (input.description ?? "").trim();
  if (description.length > TABLE_DESCRIPTION_MAX_LENGTH) {
    errors.push(
      `Description must be at most ${TABLE_DESCRIPTION_MAX_LENGTH} characters`,
    );
  }

  if (input.active !== undefined && typeof input.active !== "boolean") {
    errors.push("Active must be true or false");
  }

  if (errors.length > 0) return err(errors);

  return ok({
    capacity: input.capacity,
    description,
    active: input.active ?? true,
  });
}
