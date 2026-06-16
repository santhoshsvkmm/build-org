const mongoose = require('mongoose');

const PROJECT_STATUS = ['planning', 'active', 'on_hold', 'completed', 'cancelled'];
const PHASE_STATUS   = ['not_started', 'in_progress', 'completed', 'delayed'];

const phaseSchema = new mongoose.Schema({
  name:       { type: String, required: true, trim: true },
  order:      { type: Number, required: true },
  startDate:  { type: Date,   required: true },
  endDate:    { type: Date,   required: true },
  progress:   { type: Number, default: 0, min: 0, max: 100 },
  status:     { type: String, enum: PHASE_STATUS, default: 'not_started' },
  color:      { type: String, default: '#185FA5' },
  description: String,
}, { _id: true });

const memberSchema = new mongoose.Schema({
  user:       { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  role:       { type: String, enum: ['manager', 'engineer', 'contractor', 'viewer'], default: 'viewer' },
  joinedAt:   { type: Date, default: Date.now },
}, { _id: false });

const projectSchema = new mongoose.Schema(
  {
    name:        { type: String, required: [true, 'Project name is required'], trim: true, maxlength: 200 },
    description: { type: String, trim: true, maxlength: 2000 },
    status:      { type: String, enum: PROJECT_STATUS, default: 'planning' },
    priority:    { type: String, enum: ['low', 'medium', 'high', 'critical'], default: 'medium' },
    startDate:   { type: Date, required: [true, 'Start date is required'] },
    endDate:     { type: Date, required: [true, 'End date is required'] },
    location:    { type: String, trim: true },
    budget:      {
      total:     { type: Number, default: 0 },
      spent:     { type: Number, default: 0 },
      currency:  { type: String, default: 'USD' },
    },
    client:      {
      name:      { type: String, trim: true },
      email:     { type: String, trim: true },
      phone:     { type: String, trim: true },
    },
    phases:      [phaseSchema],
    members:     [memberSchema],
    owner:       { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    progress:    { type: Number, default: 0, min: 0, max: 100 },
    thumbnail:   String,
    tags:        [{ type: String, trim: true }],
    isArchived:  { type: Boolean, default: false },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Virtual: days remaining
projectSchema.virtual('daysRemaining').get(function () {
  if (!this.endDate) return null;
  return Math.ceil((this.endDate - Date.now()) / (1000 * 60 * 60 * 24));
});

// Virtual: budget percentage used
projectSchema.virtual('budgetUsedPercent').get(function () {
  if (!this.budget.total) return 0;
  return Math.round((this.budget.spent / this.budget.total) * 100);
});

// Auto-compute overall progress from phases
projectSchema.methods.recalculateProgress = function () {
  if (!this.phases.length) return;
  const avg = this.phases.reduce((sum, p) => sum + p.progress, 0) / this.phases.length;
  this.progress = Math.round(avg);
};

projectSchema.index({ owner: 1 });
projectSchema.index({ status: 1 });
projectSchema.index({ 'members.user': 1 });
projectSchema.index({ isArchived: 1 });

const Project = mongoose.model('Project', projectSchema);
module.exports = { Project, PROJECT_STATUS, PHASE_STATUS };
