-- Up Migration
CREATE TYPE course_status AS ENUM ('draft', 'published');

CREATE TABLE courses (
  id            uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
  instructor_id uuid          NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  title         text          NOT NULL,
  description   text          NOT NULL DEFAULT '',
  capacity      integer,
  status        course_status NOT NULL DEFAULT 'draft',
  created_at    timestamptz   NOT NULL DEFAULT now(),
  updated_at    timestamptz   NOT NULL DEFAULT now(),
  CONSTRAINT courses_title_length CHECK (char_length(title) BETWEEN 3 AND 200),
  CONSTRAINT courses_description_length CHECK (char_length(description) <= 5000),
  CONSTRAINT courses_capacity_range CHECK (capacity IS NULL OR capacity BETWEEN 1 AND 10000)
);

CREATE INDEX courses_instructor_id_idx ON courses (instructor_id);
CREATE INDEX courses_status_created_at_idx ON courses (status, created_at DESC);

CREATE TABLE enrollments (
  course_id  uuid        NOT NULL REFERENCES courses (id) ON DELETE CASCADE,
  student_id uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (course_id, student_id)
);

CREATE INDEX enrollments_student_id_idx ON enrollments (student_id);

-- Down Migration
DROP TABLE enrollments;
DROP TABLE courses;
DROP TYPE course_status;
