const mongoose = require('mongoose');

const RFI_STATUS = ['open','pending_review','answered','closed','void'];
const RFI_PRIORITY = ['low','medium','high','urgent'];

const responseSchema = new mongoose.Schema({
  author:     { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  text:       { type: String, required: true },
  attachments:[{ name: String, url: String }],
  createdAt:  { type: Date, default: Date.now },
}, { _id: true });

const rfiSchema = new mongoose.Schema({
  project:        { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
  rfiNumber:      { type: String, required: true },
  title:          { type: String, required: true, trim: true },
  description:    { type: String, required: true, trim: true },
  status:         { type: String, enum: RFI_STATUS, default: 'open' },
  priority:       { type: String, enum: RFI_PRIORITY, default: 'medium' },
  submittedBy:    { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  assignedTo:     { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  dueDate:        { type: Date },
  answeredAt:     { type: Date },
  discipline:     { type: String, trim: true },
  drawingRef:     { type: String, trim: true },
  specSection:    { type: String, trim: true },
  linkedTasks:    [{ type: mongoose.Schema.Types.ObjectId, ref: 'Task' }],
  responses:      [responseSchema],
  scheduleImpact: {
    hasImpact:    { type: Boolean, default: false },
    days:         { type: Number, default: 0 },
    description:  { type: String },
    linkedTasks:  [{ type: mongoose.Schema.Types.ObjectId, ref: 'Task' }],
  },
  costImpact: {
    hasImpact:    { type: Boolean, default: false },
    amount:       { type: Number, default: 0 },
    description:  { type: String },
  },
  attachments:    [{ name: String, url: String }],
  closedAt:       { type: Date },
  closedBy:       { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true, toJSON: { virtuals: true } });

rfiSchema.virtual('isOverdue').get(function() {
  return this.status !== 'closed' && this.dueDate && new Date() > this.dueDate;
});
rfiSchema.virtual('daysOpen').get(function() {
  const end = this.closedAt || new Date();
  return Math.ceil((end - this.createdAt) / 86400000);
});

rfiSchema.index({ project: 1, status: 1 });
rfiSchema.index({ submittedBy: 1 });

module.exports = { RFI: mongoose.model('RFI', rfiSchema), RFI_STATUS, RFI_PRIORITY };
