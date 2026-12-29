// The fixed lists behind the pathways directory, and how a closing date is written. The values are what the page's HTML holds and the
// filters match on, so never change a value; the words can change.
export const STAFF_GROUPS = [
  ["allied-health-professional", "Allied Health Professional"],
  ["dental", "Dental"],
  ["digital", "Digital"],
  ["doctors", "Doctors"],
  ["doctors-in-training", "Doctors In Training"],
  ["general-practice", "General Practice"],
  ["healthcare-science", "Healthcare Science"],
  ["admin-and-clerical", "Admin and Clerical"],
  ["education-and-training", "Education and Training"],
  ["nursing-and-midwifery", "Nursing and Midwifery"],
  ["optometry", "Optometry"],
  ["people-profession-workforce-and-od", "People Profession/Workforce and OD"],
  ["pharmacy", "Pharmacy"],
  ["physician-associate", "Physician Associate"],
  ["psychologist-therapist-and-counsellor", "Psychologist, Therapist, and Counsellor"],
  ["public-health", "Public Health"],
  ["social-care-manager", "Social Care Manager"],
  ["social-care-worker", "Social Care Worker"],
  ["social-care-local-authority", "Social Care - Local Authority"],
  ["support-worker", "Support Worker"],
];

export const ORGANISATIONS = [
  ["aneurin-bevan-uhb", "Aneurin Bevan UHB"],
  ["betsi-cadwaladr-uhb", "Betsi Cadwaladr UHB"],
  ["cardiff-and-vale-uhb", "Cardiff and Vale UHB"],
  ["cwm-taf-morgannwg-uhb", "Cwm Taf Morgannwg UHB"],
  ["digital-health-and-care-wales", "Digital Health and Care Wales"],
  ["health-education-and-improvement-wales", "Health Education and Improvement Wales"],
  ["hywel-dda-uhb", "Hywel Dda UHB"],
  ["nhs-wales-shared-services-partnership", "NHS Wales Shared Services Partnership"],
  ["nhs-wales-performance-and-improvement", "NHS Wales Performance and Improvement"],
  ["powys-teaching-hb", "Powys Teaching HB"],
  ["public-health-wales", "Public Health Wales"],
  ["social-care-wales", "Social Care Wales"],
  ["swansea-bay-uhb", "Swansea Bay UHB"],
  ["velindre-nhs-trust", "Velindre NHS Trust"],
  ["welsh-ambulance-service-trust", "Welsh Ambulance Service Trust"],
];

export const DELIVERY = ["Virtual", "In person", "Hybrid"];

export const APPLICATIONS = [{ value: "date", label: "Open until a closing date" }, { value: "open", label: "Open all year" }, { value: "later", label: "Opens later" }, { value: "closed", label: "Closed, with no new date yet" }];

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v ?? ""));
// "2027-03-14" reads "14 March 2027".
export function dateText(v) {
  const [y, m, d] = String(v).split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}
