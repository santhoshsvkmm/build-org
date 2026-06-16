const mongoose = require('mongoose');

const TASK_STATUS   = ['not_started', 'in_progress', 'completed', 'delayed', 'at_risk', 'cancelled'];
const TASK_PRIORITY = ['low', 'medium', 'high', 'critical'];

const commentSchema = new mongoose.Schema({
  author:    { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  text:      { type: String, required: true, trim: true, maxlength: 1000 },
  createdAt: { type: Date, default: Date.now },
}, { _id: true });

const revisionSchema = new mongoose.Schema({
  revisedBy:  { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  field:      { type: String, required: true },
  oldValue:   mongoose.Schema.Types.Mixed,
  newValue:   mongoose.Schema.Types.Mixed,
  reason:     { type: String, trim: true },
  revisedAt:  { type: Date, default: Date.now },
}, { _id: true });

const taskSchema = new mongoose.Schema(
  {
    name:         { type: String, required: [true, 'Task name is required'], trim: true, maxlength: 300 },
    description:  { type: String, trim: true, maxlength: 2000 },
    project:      { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    phase:        { type: mongoose.Schema.Types.ObjectId }, // references Project.phases._id
    phaseName:    { type: String, trim: true },
    status:       { type: String, enum: TASK_STATUS, default: 'not_started' },
    priority:     { type: String, enum: TASK_PRIORITY, default: 'medium' },
    assignedTo:   [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    createdBy:    { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    startDate:    { type: Date, required: [true, 'Start date is required'] },
    endDate:      { type: Date, required: [true, 'End date is required'] },
    // Baseline for revision comparison
    baselineStartDate: { type: Date },
    baselineEndDate:   { type: Date },
    progress:     { type: Number, default: 0, min: 0, max: 100 },
    dependencies: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Task' }],
    tags:         [{ type: String, trim: true }],
    comments:     [commentSchema],
    revisions:    [revisionSchema],
    completedAt:  { type: Date },
    estimatedHours: { type: Number, min: 0 },
    actualHours:    { type: Number, min: 0 },
    costEstimate:   { type: Number, min: 0 },
    costActual:     { type: Number, min: 0 },
    notes:        { type: String, trim: true, maxlength: 1000 },
    isArchived:   { type: Boolean, default: false },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Set baseline on first save
taskSchema.pre('save', function (next) {
  if (this.isNew) {
    this.baselineStartDate = this.startDate;
    this.baselineEndDate   = this.endDate;
  }
  if (this.status === 'completed' && !this.completedAt) {
    this.completedAt = new Date();
    this.progress = 100;
  }
  next();
});

// Virtual: delay in days
taskSchema.virtual('delayDays').get(function () {
  if (!this.baselineEndDate || !this.endDate) return 0;
  return Math.ceil((this.endDate - this.baselineEndDate) / (1000 * 60 * 60 * 24));
});

// Virtual: is overdue
taskSchema.virtual('isOverdue').get(function () {
  return this.status !== 'completed' && this.endDate < new Date();
});

taskSchema.index({ project: 1, status: 1 });
taskSchema.index({ assignedTo: 1 });
taskSchema.index({ endDate: 1 });
taskSchema.index({ phase: 1 });

const Task = mongoose.model('Task', taskSchema);
module.exports = { Task, TASK_STATUS, TASK_PRIORITY };
