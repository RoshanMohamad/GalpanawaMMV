-- Partial / fuzzy name search (R-27) without a separate search service.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS "Student_fullName_trgm_idx"
  ON "Student" USING GIN ("fullName" gin_trgm_ops);

CREATE INDEX IF NOT EXISTS "Student_nameWithInitials_trgm_idx"
  ON "Student" USING GIN ("nameWithInitials" gin_trgm_ops);

CREATE INDEX IF NOT EXISTS "Staff_fullName_trgm_idx"
  ON "Staff" USING GIN ("fullName" gin_trgm_ops);
