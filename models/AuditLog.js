const mongoose = require('mongoose');

const auditLogSchema = new mongoose.Schema({
  actor:      { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  actorName:  { type: String },
  actorRole:  { type: String },
  action:     { type: String, required: true },  // e.g. 'user.create', 'role.update'
  resource:   { type: String, required: true },  // 'user', 'role', 'project', 'task'
  resourceId: { type: mongoose.Schema.Types.ObjectId },
  resourceName: { type: String },
  changes:    { type: mongoose.Schema.Types.Mixed }, // { field: { old, new } }
  meta:       { type: mongoose.Schema.Types.Mixed },
  ip:         { type: String },
  userAgent:  { type: String },
  status:     { type: String, enum: ['success','failure'], default: 'success' },
}, { timestamps: true });

auditLogSchema.index({ actor: 1 });
auditLogSchema.index({ resource: 1, resourceId: 1 });
auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ action: 1 });

const AuditLog = mongoose.model('AuditLog', auditLogSchema);
module.exports = { AuditLog };
