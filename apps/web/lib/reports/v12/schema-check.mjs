/**
 * A small JSON Schema checker for the keywords report_data.json's schema uses (type, const, enum, required, properties,
 * additionalProperties, items, pattern, minimum, not, anyOf). Returns the list of errors; empty = valid.
 */
const typeOf = (value) => (value === null ? "null" : Array.isArray(value) ? "array" : Number.isInteger(value) ? "integer" : typeof value);
const matchesType = (value, type) => {
  const actual = typeOf(value);
  return (Array.isArray(type) ? type : [type]).some((item) => item === actual || (item === "number" && actual === "integer"));
};

export function checkSchema(schema, value, path = "$") {
  const errors = [];
  if (schema.type && !matchesType(value, schema.type)) return [`${path}: expected ${schema.type}, got ${typeOf(value)}`];
  if ("const" in schema && value !== schema.const) errors.push(`${path}: expected ${JSON.stringify(schema.const)}`);
  if (schema.enum && !schema.enum.includes(value)) errors.push(`${path}: not one of ${schema.enum.join(", ")}`);
  if (schema.pattern && typeof value === "string" && !new RegExp(schema.pattern).test(value)) errors.push(`${path}: does not match ${schema.pattern}`);
  if (typeof schema.minimum === "number" && typeof value === "number" && value < schema.minimum) errors.push(`${path}: below ${schema.minimum}`);
  if (schema.not && !checkSchema(schema.not, value, path).length) errors.push(`${path}: matches a forbidden shape`);
  if (schema.anyOf && !schema.anyOf.some((option) => !checkSchema(option, value, path).length)) errors.push(`${path}: matches none of anyOf`);
  if (typeOf(value) === "object") {
    for (const key of schema.required ?? []) if (!(key in value)) errors.push(`${path}: missing ${key}`);
    for (const [key, inner] of Object.entries(value)) {
      if (schema.properties?.[key]) errors.push(...checkSchema(schema.properties[key], inner, `${path}.${key}`));
      else if (schema.additionalProperties === false) errors.push(`${path}: unexpected ${key}`);
      else if (schema.additionalProperties && typeof schema.additionalProperties === "object") errors.push(...checkSchema(schema.additionalProperties, inner, `${path}.${key}`));
    }
  }
  if (Array.isArray(value) && schema.items) value.forEach((item, index) => errors.push(...checkSchema(schema.items, item, `${path}[${index}]`)));
  return errors;
}
