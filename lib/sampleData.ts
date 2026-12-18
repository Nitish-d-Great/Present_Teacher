import type { Batch, Centre, CentreData, Student } from "./types";

export function newCentre(name: string, city: string, language: Centre["language"] = "en"): Centre {
  return {
    name,
    city,
    language,
    notArrivedDelayMin: 15,
    alerts: { arrived: true, not_arrived: true, left_early: true, class_ended: true, class_cancelled: true },
  };
}

export function emptyCentreData(centre: Centre): CentreData {
  return { centre, batches: [], students: [], sessions: {}, messages: [], staffNames: {}, holidays: [] };
}

const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];

export function sampleBatches(): Batch[] {
  return [
    { id: "b-maths10", name: "Class 10 Maths", subject: "Maths", days: ALL_DAYS, start: "16:00", end: "17:30", archived: false },
    { id: "b-chem12", name: "Class 12 Chemistry", subject: "Chemistry", days: [1, 3, 5], start: "17:30", end: "19:00", archived: false },
    { id: "b-phy11", name: "Class 11 Physics", subject: "Physics", days: [2, 4, 6], start: "18:00", end: "19:30", archived: false },
    { id: "b-bio", name: "NEET Foundation Biology", subject: "Biology", days: ALL_DAYS, start: "07:00", end: "08:30", archived: false },
  ];
}

// Fictional students and numbers, for demos only.
const SAMPLE: [string, string, string, Student["optIn"], string[]][] = [
  ["Aarav Sharma", "Rakesh Sharma", "+919800000101", "confirmed", ["b-maths10", "b-bio"]],
  ["Diya Verma", "Sunita Verma", "+919800000102", "confirmed", ["b-maths10"]],
  ["Kabir Singh", "Harpreet Singh", "+919800000103", "confirmed", ["b-maths10", "b-chem12"]],
  ["Ananya Gupta", "Neha Gupta", "+919800000104", "confirmed", ["b-maths10"]],
  ["Vihaan Mishra", "Alok Mishra", "+919800000105", "pending", ["b-maths10"]],
  ["Ishita Yadav", "Ramesh Yadav", "+919800000106", "confirmed", ["b-maths10", "b-bio"]],
  ["Arjun Tiwari", "Manoj Tiwari", "+919800000107", "confirmed", ["b-chem12", "b-phy11"]],
  ["Saanvi Pandey", "Kavita Pandey", "+919800000108", "confirmed", ["b-chem12"]],
  ["Reyansh Srivastava", "Vivek Srivastava", "+919800000109", "opted_out", ["b-chem12", "b-phy11"]],
  ["Myra Agarwal", "Pooja Agarwal", "+919800000110", "confirmed", ["b-phy11", "b-bio"]],
  ["Aditya Dubey", "Sanjay Dubey", "+919800000111", "confirmed", ["b-phy11"]],
  ["Kiara Saxena", "Ritu Saxena", "+919800000112", "pending", ["b-bio"]],
];

export function sampleStudents(): Student[] {
  return SAMPLE.map(([name, parentName, parentPhone, optIn, batchIds], i) => ({
    id: `s-${i + 1}`,
    name,
    parentName,
    parentPhone,
    parentPhone2: null,
    optIn,
    batchIds,
    archived: false,
    linkedParents: 0,
  }));
}
