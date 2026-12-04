// A small stand-in for the pgvector extension on PGlite, written in SQL (ADR 0071). PGlite 0.6
// has no `vector` extension in its own package (it is in `@electric-sql/pglite-pgvector`, which
// is not a dependency yet). The shim gives the parts that the store uses: the type `vector(n)`
// with the text form `[1,2,3]`, and the cosine distance operator `<=>`. It has no index.
import type { PGlite } from '@electric-sql/pglite'

export const PGVECTOR_SHIM = `
CREATE TYPE vector;
CREATE FUNCTION vector_in(cstring) RETURNS vector AS 'textin' LANGUAGE internal IMMUTABLE STRICT;
CREATE FUNCTION vector_out(vector) RETURNS cstring AS 'textout' LANGUAGE internal IMMUTABLE STRICT;
CREATE FUNCTION vector_typmod_in(cstring[]) RETURNS integer AS 'varchartypmodin' LANGUAGE internal IMMUTABLE STRICT;
CREATE TYPE vector (
  INPUT = vector_in,
  OUTPUT = vector_out,
  TYPMOD_IN = vector_typmod_in,
  INTERNALLENGTH = VARIABLE,
  STORAGE = extended
);
CREATE CAST (vector AS text) WITHOUT FUNCTION;
CREATE FUNCTION vector_cosine_distance(a vector, b vector) RETURNS float8 LANGUAGE sql IMMUTABLE AS $$
  WITH x AS (
    SELECT string_to_array(btrim(a::text, '[]'), ',')::float8[] AS u,
           string_to_array(btrim(b::text, '[]'), ',')::float8[] AS v
  )
  SELECT 1 - sum(u[i] * v[i]) / nullif(sqrt(sum(u[i] * u[i])) * sqrt(sum(v[i] * v[i])), 0)
  FROM x, generate_subscripts(u, 1) AS i
$$;
CREATE OPERATOR <=> (LEFTARG = vector, RIGHTARG = vector, FUNCTION = vector_cosine_distance);
`

export async function installPgvectorShim(db: PGlite): Promise<void> {
  await db.exec(PGVECTOR_SHIM)
}
