const mongoose = require('mongoose');

const weatherLogSchema = new mongoose.Schema({
  project:     { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
  date:        { type: Date, required: true },
  temperature: { high: Number, low: Number, unit: { type: String, default: 'C' } },
  conditions:  { type: String, enum: ['sunny','partly_cloudy','cloudy','light_rain','heavy_rain','thunderstorm','snow','fog','high_winds','extreme_heat','clear'] },
  windSpeed:   { type: Number },
  windUnit:    { type: String, default: 'km/h' },
  precipitation:{ type: Number, default: 0 },
  humidity:    { type: Number },
  workable:    { type: Boolean, default: true },
  delayReason: { type: String },
  affectedTasks:[{ type: mongoose.Schema.Types.ObjectId, ref: 'Task' }],
  workerCount: { type: Number, default: 0 },
  activitiesCompleted: [{ type: String }],
  issues:      [{ type: String }],
  photos:      [{ url: String, caption: String }],
  loggedBy:    { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  source:      { type: String, enum: ['manual','api'], default: 'manual' },
}, { timestamps: true });

weatherLogSchema.index({ project: 1, date: -1 });
module.exports = { WeatherLog: mongoose.model('WeatherLog', weatherLogSchema) };
