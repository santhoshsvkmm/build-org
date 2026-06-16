const mongoose = require('mongoose');

// ── Labor / Crew ──────────────────────────────────────────────────────────────
const laborSchema = new mongoose.Schema({
  name:        { type: String, required: true, trim: true },
  employeeId:  { type: String, trim: true },
  skills:      [{ type: String, trim: true }],
  certifications: [{
    name: String, number: String,
    issuedAt: Date, expiresAt: Date, isExpired: Boolean,
  }],
  role:        { type: String, trim: true },
  trade:       { type: String, enum: ['general','carpenter','electrician','plumber','welder','crane_operator','concrete_finisher','steel_erector','hvac_tech','safety_officer','foreman','superintendent','other'] },
  hourlyRate:  { type: Number, default: 0 },
  overtimeRate:{ type: Number, default: 0 },
  availability: [{
    date:      Date,
    available: Boolean,
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project' },
    shift:     { type: String, enum: ['day','night','full'] },
  }],
  currentProject: { type: mongoose.Schema.Types.ObjectId, ref: 'Project' },
  contact:     { phone: String, email: String },
  isActive:    { type: Boolean, default: true },
  company:     { type: String },
}, { timestamps: true, toJSON: { virtuals: true } });

laborSchema.index({ trade: 1, isActive: 1 });
laborSchema.index({ 'skills': 1 });

// ── Equipment ─────────────────────────────────────────────────────────────────
const maintenanceLogSchema = new mongoose.Schema({
  type:       { type: String, enum: ['preventive','corrective','inspection','emergency'] },
  description:{ type: String },
  startDate:  Date, endDate: Date,
  cost:       Number,
  performedBy:{ type: String },
  nextDueDate:Date,
  status:     { type: String, enum: ['scheduled','in_progress','completed','overdue'], default: 'scheduled' },
}, { _id: true, timestamps: true });

const equipmentSchema = new mongoose.Schema({
  name:        { type: String, required: true, trim: true },
  assetId:     { type: String, unique: true, sparse: true },
  category:    { type: String, enum: ['excavator','crane','concrete_pump','scaffold','loader','compactor','generator','pump','formwork','scaffold','vehicle','drill','other'] },
  make:        { type: String }, model: { type: String }, year: { type: Number },
  status:      { type: String, enum: ['available','in_use','maintenance','unavailable','retired'], default: 'available' },
  currentProject: { type: mongoose.Schema.Types.ObjectId, ref: 'Project' },
  assignedTo:  { type: mongoose.Schema.Types.ObjectId, ref: 'Project' },
  hourlyRate:  { type: Number, default: 0 },
  dailyRate:   { type: Number, default: 0 },
  maintenanceLogs: [maintenanceLogSchema],
  nextMaintenanceDate: Date,
  maintenanceIntervalDays: { type: Number, default: 90 },
  location:    { type: String },
  notes:       { type: String },
  isActive:    { type: Boolean, default: true },
}, { timestamps: true, toJSON: { virtuals: true } });

equipmentSchema.virtual('isMaintenanceDue').get(function() {
  if (!this.nextMaintenanceDate) return false;
  return new Date() >= new Date(this.nextMaintenanceDate.getTime() - 7 * 86400000);
});
equipmentSchema.index({ status: 1, category: 1 });

// ── Material ──────────────────────────────────────────────────────────────────
const materialSchema = new mongoose.Schema({
  name:        { type: String, required: true, trim: true },
  sku:         { type: String, trim: true },
  category:    { type: String, enum: ['concrete','steel','timber','glass','insulation','roofing','electrical','plumbing','finishing','hardware','safety','other'] },
  unit:        { type: String, default: 'unit' },
  unitCost:    { type: Number, default: 0 },
  project:     { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true },
  phase:       { type: mongoose.Schema.Types.ObjectId },
  phaseName:   { type: String },
  linkedTask:  { type: mongoose.Schema.Types.ObjectId, ref: 'Task' },
  // BOM quantities
  quantityRequired: { type: Number, default: 0 },
  quantityOrdered:  { type: Number, default: 0 },
  quantityReceived: { type: Number, default: 0 },
  quantityUsed:     { type: Number, default: 0 },
  // JIT procurement
  leadTimeDays:  { type: Number, default: 7 },
  orderByDate:   { type: Date },
  requiredByDate:{ type: Date },
  supplier:      { name: String, contact: String, email: String },
  procurementStatus: { type: String, enum: ['not_ordered','ordered','partial','delivered','surplus','shortage'], default: 'not_ordered' },
  purchaseOrders:[{
    poNumber: String, orderedQty: Number, orderedAt: Date,
    expectedDelivery: Date, actualDelivery: Date,
    unitCost: Number, totalCost: Number, status: String,
  }],
  notes:  { type: String },
  alerts: [{ message: String, type: String, createdAt: { type: Date, default: Date.now } }],
}, { timestamps: true, toJSON: { virtuals: true } });

materialSchema.virtual('totalCost').get(function() {
  return this.quantityRequired * this.unitCost;
});
materialSchema.virtual('shortfall').get(function() {
  return Math.max(0, this.quantityRequired - this.quantityReceived - this.quantityOrdered);
});
materialSchema.virtual('isJITAlert').get(function() {
  if (!this.orderByDate || this.procurementStatus !== 'not_ordered') return false;
  return new Date() >= new Date(this.orderByDate.getTime() - 3 * 86400000);
});
materialSchema.index({ project: 1, procurementStatus: 1 });
materialSchema.index({ orderByDate: 1 });

// ── Resource Allocation ───────────────────────────────────────────────────────
const allocationSchema = new mongoose.Schema({
  project:     { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true },
  task:        { type: mongoose.Schema.Types.ObjectId, ref: 'Task' },
  phaseName:   { type: String },
  resourceType:{ type: String, enum: ['labor','equipment'], required: true },
  resourceId:  { type: mongoose.Schema.Types.ObjectId, required: true },
  startDate:   { type: Date, required: true },
  endDate:     { type: Date, required: true },
  hoursPerDay: { type: Number, default: 8 },
  quantity:    { type: Number, default: 1 },
  notes:       { type: String },
  hasConflict: { type: Boolean, default: false },
}, { timestamps: true });

allocationSchema.index({ resourceId: 1, startDate: 1, endDate: 1 });
allocationSchema.index({ project: 1 });

module.exports = {
  Labor:      mongoose.model('Labor', laborSchema),
  Equipment:  mongoose.model('Equipment', equipmentSchema),
  Material:   mongoose.model('Material', materialSchema),
  Allocation: mongoose.model('Allocation', allocationSchema),
};
