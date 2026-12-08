function calculateGrade(percentage) {
  const p = Number(percentage || 0);
  if (p >= 91) return { grade: 'A1', gradePoint: 10.0 };
  if (p >= 81) return { grade: 'A2', gradePoint: 9.0 };
  if (p >= 71) return { grade: 'B1', gradePoint: 8.0 };
  if (p >= 61) return { grade: 'B2', gradePoint: 7.0 };
  if (p >= 51) return { grade: 'C1', gradePoint: 6.0 };
  if (p >= 41) return { grade: 'C2', gradePoint: 5.0 };
  if (p >= 33) return { grade: 'D', gradePoint: 4.0 };
  return { grade: 'E', gradePoint: 0.0 };
}

module.exports = { calculateGrade };
