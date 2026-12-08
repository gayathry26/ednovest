import { useEffect, useState } from 'react';
import api from '../api.js';
import { Field, Select } from './ui.jsx';

/**
 * Class → Section cascading picker. Emits integer IDs only (class_id, section_id).
 * The backend already scopes classes/sections for FACULTY to their assignments.
 */
export default function ClassSectionPicker({ classId, sectionId, onChange, extra }) {
  const [classes, setClasses] = useState([]);
  const [sections, setSections] = useState([]);

  useEffect(() => {
    api.get('/academics/classes').then((r) => setClasses(r.data.data)).catch(() => setClasses([]));
  }, []);

  useEffect(() => {
    if (!classId) {
      setSections([]);
      return;
    }
    api.get('/academics/sections', { params: { class_id: classId } }).then((r) => setSections(r.data.data)).catch(() => setSections([]));
  }, [classId]);

  return (
    <>
      <Field label="Class">
        <Select
          value={classId}
          onChange={(v) => onChange({ classId: v ? Number(v) : '', sectionId: '' })}
          options={classes}
          valueKey="class_id"
          labelKey="name"
          placeholder="Select class"
        />
      </Field>
      <Field label="Section">
        <Select
          value={sectionId}
          onChange={(v) => onChange({ classId, sectionId: v ? Number(v) : '' })}
          options={sections}
          valueKey="section_id"
          labelKey={(s) => `Section ${s.name} (${s.student_count} students)`}
          placeholder={classId ? 'Select section' : 'Select class first'}
          disabled={!classId}
        />
      </Field>
      {extra}
    </>
  );
}
