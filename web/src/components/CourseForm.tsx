import { useState, type FormEvent } from 'react';
import { ApiError } from '../api/client';
import type { CourseInput } from '../api/types';
import { ErrorMessage } from './ErrorMessage';

interface Props {
  initial?: CourseInput;
  submitLabel: string;
  onSubmit: (input: CourseInput) => Promise<void>;
}

type Errors = Partial<Record<keyof CourseInput, string>>;

/** Mirrors the server's rules so most mistakes are caught before a round-trip. */
export function validateCourse(input: { title: string; capacity: string }): Errors {
  const errors: Errors = {};
  const title = input.title.trim();
  if (title.length < 3) errors.title = 'Title must be at least 3 characters';
  else if (title.length > 200) errors.title = 'Title must be at most 200 characters';
  if (input.capacity.trim() !== '') {
    const n = Number(input.capacity);
    if (!Number.isInteger(n) || n < 1 || n > 10_000) {
      errors.capacity = 'Capacity must be a whole number from 1 to 10000';
    }
  }
  return errors;
}

export function CourseForm({ initial, submitLabel, onSubmit }: Props) {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [capacity, setCapacity] = useState(initial?.capacity?.toString() ?? '');
  const [status, setStatus] = useState(initial?.status ?? 'draft');
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<unknown>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const clientErrors = validateCourse({ title, capacity });
    setErrors(clientErrors);
    setFormError(null);
    if (Object.keys(clientErrors).length > 0) return;

    setSaving(true);
    try {
      await onSubmit({
        title: title.trim(),
        description: description.trim(),
        capacity: capacity.trim() === '' ? null : Number(capacity),
        status,
      });
    } catch (error) {
      if (error instanceof ApiError && error.fieldErrors.length > 0) {
        setErrors({
          title: error.fieldMessage('title'),
          description: error.fieldMessage('description'),
          capacity: error.fieldMessage('capacity'),
          status: error.fieldMessage('status'),
        } as Errors);
      }
      setFormError(error);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="form" onSubmit={(e) => void handleSubmit(e)} noValidate>
      <ErrorMessage error={formError} />
      <div className="field">
        <label htmlFor="course-title">Title</label>
        <input
          id="course-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={200}
          required
          aria-invalid={Boolean(errors.title)}
          aria-describedby={errors.title ? 'course-title-error' : undefined}
        />
        {errors.title && (
          <p id="course-title-error" className="field-error">
            {errors.title}
          </p>
        )}
      </div>
      <div className="field">
        <label htmlFor="course-description">Description</label>
        <textarea
          id="course-description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={5000}
          rows={6}
        />
        {errors.description && <p className="field-error">{errors.description}</p>}
      </div>
      <div className="field-row">
        <div className="field">
          <label htmlFor="course-capacity">Capacity (optional)</label>
          <input
            id="course-capacity"
            inputMode="numeric"
            value={capacity}
            onChange={(e) => setCapacity(e.target.value)}
            placeholder="Unlimited"
            aria-invalid={Boolean(errors.capacity)}
            aria-describedby={errors.capacity ? 'course-capacity-error' : undefined}
          />
          {errors.capacity && (
            <p id="course-capacity-error" className="field-error">
              {errors.capacity}
            </p>
          )}
        </div>
        <div className="field">
          <label htmlFor="course-status">Visibility</label>
          <select
            id="course-status"
            value={status}
            onChange={(e) => setStatus(e.target.value as CourseInput['status'])}
          >
            <option value="draft">Draft (only you can see it)</option>
            <option value="published">Published (in the catalog)</option>
          </select>
        </div>
      </div>
      <button type="submit" className="btn btn-primary" disabled={saving}>
        {saving ? 'Saving…' : submitLabel}
      </button>
    </form>
  );
}
