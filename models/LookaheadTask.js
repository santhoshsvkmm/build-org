const mongoose = require('mongoose');

const lookaheadTaskSchema = new mongoose.Schema({
  project:     { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
  sourceTask:  { type: mongoose.Schema.Types.ObjectId, ref: 'Task' },
  title:       { type: String, required: true },
  description: { type: String },
  assignedTo:  [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  crew:        [{ type: mongoose.Schema.Types.ObjectId }],
  plannedDate: { type: Date, required: true },
  duration:    { type: Number, default: 1 },
  status:      { type: String, enum: ['backlog','ready','in_progress','blocked','complete','deferred'], default: 'backlog' },
  week:        { type: Number },
  weekYear:    { type: Number },
  constraints: [{
    type:     { type: String, enum: ['material','labor','equipment','permit','inspection','weather','access','design','other'] },
    description: String,
    resolved: { type: Boolean, default: false },
    resolvedAt: Date,
  }],
  percentComplete: { type: Number, default: 0, min: 0, max: 100 },
  priority:    { type: String, enum: ['low','medium','high','critical'], default: 'medium' },
  notes:       { type: String },
}, { timestamps: true });

lookaheadTaskSchema.index({ project: 1, week: 1, weekYear: 1 });
lookaheadTaskSchema.index({ status: 1 });
module.exports = { LookaheadTask: mongoose.model('LookaheadTask', lookaheadTaskSchema) };
