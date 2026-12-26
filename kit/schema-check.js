// Leave Word partner kit: a small JSON Schema checker, enough for legacy-request.schema.json.
// No packages. It supports $ref (to #/$defs/...), type, const, enum, properties,
// required, additionalProperties: false, items, minItems, minLength, maxLength, pattern
// and oneOf, and fails loudly on any other keyword, so it never passes something it
// did not check.

const KNOWN = new Set(["$schema", "$id", "$ref", "$defs", "title", "description", "type", "const", "enum", "properties",
  "required", "additionalProperties", "items", "minItems", "minLength", "maxLength", "pattern", "oneOf", "x-actions"]);

function typeOf(value) {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  if (Number.isInteger(value)) return "integer";
  return typeof value;
}

function resolve(root, ref) {
  if (!ref.startsWith("#/")) throw new Error(`Only local $ref is supported: ${ref}`);
  let node = root;
  for (const part of ref.slice(2).split("/")) {
    node = node?.[part];
    if (node === undefined) throw new Error(`Unknown $ref: ${ref}`);
  }
  return node;
}

/**
 * Check a value against a schema.
 *
 * :param schema: The schema, or a part of it.
 * :param value: The value to check.
 * :param root: The whole schema document, for $ref.
 * :param path: Where the value sits, for messages.
 * :return: A list of problems, empty when the value fits.
 */
export function checkAgainst(schema, value, root = schema, path = "value") {
  for (const key of Object.keys(schema)) if (!KNOWN.has(key)) throw new Error(`Unsupported schema keyword: ${key}`);
  if (schema.$ref) return checkAgainst(resolve(root, schema.$ref), value, root, path);
  const problems = [];
  if (schema.oneOf) {
    const fits = schema.oneOf.filter((s) => checkAgainst(s, value, root, path).length === 0).length;
    if (fits !== 1) problems.push(`${path} fits ${fits} of the allowed shapes, not exactly one`);
    return problems;
  }
  if ("const" in schema && JSON.stringify(value) !== JSON.stringify(schema.const)) problems.push(`${path} must be ${JSON.stringify(schema.const)}`);
  if (schema.enum && !schema.enum.some((v) => JSON.stringify(v) === JSON.stringify(value))) problems.push(`${path} is not one of the allowed values`);
  if (schema.type) {
    const actual = typeOf(value);
    const ok = schema.type === actual || (schema.type === "number" && actual === "integer");
    if (!ok) return [...problems, `${path} must be ${schema.type}, not ${actual}`];
  }
  if (typeof value === "string") {
    if (schema.minLength !== undefined && value.length < schema.minLength) problems.push(`${path} is too short`);
    if (schema.maxLength !== undefined && value.length > schema.maxLength) problems.push(`${path} is too long`);
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) problems.push(`${path} does not match ${schema.pattern}`);
  }
  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) problems.push(`${path} has too few items`);
    if (schema.items) value.forEach((v, i) => problems.push(...checkAgainst(schema.items, v, root, `${path}[${i}]`)));
  }
  if (typeOf(value) === "object") {
    for (const key of schema.required || []) if (!Object.hasOwn(value, key)) problems.push(`${path}.${key} is missing`);
    const props = schema.properties || {};
    for (const [key, v] of Object.entries(value)) {
      if (props[key]) problems.push(...checkAgainst(props[key], v, root, `${path}.${key}`));
      else if (schema.additionalProperties === false) problems.push(`${path}.${key} is not allowed`);
    }
  }
  return problems;
}
