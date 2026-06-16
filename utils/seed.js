require('dotenv').config();
const mongoose = require('mongoose');
const { User } = require('../models/User');
const { Role, ALL_PERMISSIONS } = require('../models/Role');
const { Project } = require('../models/Project');
const { Task } = require('../models/Task');
const { AuditLog } = require('../models/AuditLog');
const { Labor, Equipment, Material } = require('../models/Resource');
const { Permit } = require('../models/Permit');
const { WeatherLog } = require('../models/WeatherLog');
const { LookaheadTask } = require('../models/LookaheadTask');
const { RFI } = require('../models/RFI');
const { ChangeOrder } = require('../models/ChangeOrder');

const SYSTEM_ROLE_DEFS = [
  { name:'Super Admin',      slug:'super_admin',     description:'Full unrestricted system access.',                                                color:'#f05c5c', isSystem:true, permissions:ALL_PERMISSIONS.map(p=>p.key), canBeGrantedBy:['super_admin'] },
  { name:'Admin',            slug:'admin',           description:'Manages users, roles, and all projects.',                                        color:'#f0a832', isSystem:true, permissions:ALL_PERMISSIONS.map(p=>p.key).filter(p=>!['role:delete','system:settings'].includes(p)), canBeGrantedBy:['super_admin','admin'] },
  { name:'Project Manager',  slug:'project_manager', description:'Creates and manages projects, tasks, and team.',                                 color:'#4f8ef7', isSystem:true, permissions:['user:read','project:create','project:read','project:update','project:manage_members','project:manage_phases','task:create','task:read','task:update','task:delete','task:revise','task:bulk_update','report:read','report:export'], canBeGrantedBy:['super_admin','admin'] },
  { name:'Site Engineer',    slug:'site_engineer',   description:'On-site team lead. Creates and updates tasks.',                                  color:'#3ecb8a', isSystem:true, permissions:['project:read','task:create','task:read','task:update','task:revise','report:read'], canBeGrantedBy:['super_admin','admin','project_manager'] },
  { name:'Contractor',       slug:'contractor',      description:'External contractor. Views projects, updates own tasks.',                        color:'#7b5cf0', isSystem:true, permissions:['project:read','task:read','task:update'], canBeGrantedBy:['super_admin','admin','project_manager'] },
  { name:'Viewer',           slug:'viewer',          description:'Read-only access to projects and reports.',                                      color:'#8a90a0', isSystem:true, permissions:['project:read','task:read','report:read'], canBeGrantedBy:['super_admin','admin','project_manager','site_engineer'] },
  { name:'QA Inspector',     slug:'qa_inspector',    description:'Quality assurance. Updates task statuses and exports reports.',                  color:'#4fc3f7', isSystem:false, permissions:['project:read','task:read','task:update','report:read','report:export'], canBeGrantedBy:['super_admin','admin','project_manager'] },
  { name:'Finance Reviewer', slug:'finance_reviewer',description:'Reviews budget and cost data. Advanced report access.',                          color:'#f0a832', isSystem:false, permissions:['project:read','task:read','report:read','report:export','report:advanced'], canBeGrantedBy:['super_admin','admin'] },
];

async function seed() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('✅ Connected to MongoDB\n');

  // Clear all
  await Promise.all([
    User.deleteMany(), Role.deleteMany(), Project.deleteMany(),
    Task.deleteMany(), AuditLog.deleteMany(), Labor.deleteMany(),
    Equipment.deleteMany(), Material.deleteMany(), Permit.deleteMany(),
    WeatherLog.deleteMany(), LookaheadTask.deleteMany(),
    RFI.deleteMany(), ChangeOrder.deleteMany(),
  ]);
  console.log('🗑  Cleared existing data\n');

  // ── Roles ──────────────────────────────────────────────────────────────────
  console.log('📋 Creating roles…');
  const roles = {};
  for (const def of SYSTEM_ROLE_DEFS) {
    const r = await Role.create(def);
    roles[def.slug] = r;
    console.log(`   ${def.name.padEnd(20)} (${def.permissions.length} permissions)`);
  }

  // ── Users ──────────────────────────────────────────────────────────────────
  console.log('\n👤 Creating users…');
  const users = await User.create([
    { name:'Super Admin',    email:'superadmin@buildtrack.com', password:'Admin@1234', roleRef:roles.super_admin._id,     roleName:'super_admin',     company:'BuildTrack',         jobTitle:'System Administrator',  isActive:true },
    { name:'Alice Johnson',  email:'alice@buildtrack.com',      password:'Admin@1234', roleRef:roles.admin._id,            roleName:'admin',           company:'BuildTrack HQ',      jobTitle:'Operations Admin',      department:'Operations', isActive:true },
    { name:'Bob Martinez',   email:'bob@buildtrack.com',        password:'Admin@1234', roleRef:roles.project_manager._id,  roleName:'project_manager', company:'Riverside LLC',      jobTitle:'Senior PM',             department:'Project Delivery', isActive:true },
    { name:'Carol Chen',     email:'carol@buildtrack.com',      password:'Admin@1234', roleRef:roles.site_engineer._id,    roleName:'site_engineer',   company:'GeoTech Inc',        jobTitle:'Lead Site Engineer',    department:'Engineering', isActive:true },
    { name:'Dave Patel',     email:'dave@buildtrack.com',       password:'Admin@1234', roleRef:roles.contractor._id,       roleName:'contractor',      company:'IronBuild Ltd',      jobTitle:'Steel Contractor',      department:'Structural', isActive:true },
    { name:'Eve Wilson',     email:'eve@buildtrack.com',        password:'Admin@1234', roleRef:roles.viewer._id,           roleName:'viewer',          company:'Client Corp',        jobTitle:'Client Representative', isActive:true },
    { name:'Frank Torres',   email:'frank@buildtrack.com',      password:'Admin@1234', roleRef:roles.qa_inspector._id,     roleName:'qa_inspector',    company:'QualCheck',          jobTitle:'QA Inspector',          department:'Quality', isActive:true },
    { name:'Grace Kim',      email:'grace@buildtrack.com',      password:'Admin@1234', roleRef:roles.finance_reviewer._id, roleName:'finance_reviewer',company:'BuildTrack Finance', jobTitle:'Finance Analyst',       department:'Finance', isActive:true },
  ]);
  const [superAdmin, alice, bob, carol, dave, eve, frank, grace] = users;
  users.forEach(u => console.log(`   ${u.roleName.padEnd(20)} → ${u.email}`));

  // ── Project ────────────────────────────────────────────────────────────────
  console.log('\n🏗  Creating project…');
  const project = await Project.create({
    name:'Riverside Tower — Phase 2',
    description:'24-storey mixed-use tower. Phase 2 covers structural, MEP, envelope, and finishes.',
    status:'active', priority:'high',
    startDate:new Date('2025-01-06'), endDate:new Date('2025-11-30'),
    location:'14 Riverside Blvd, Chennai, TN 600001',
    budget:{ total:6800000, spent:4200000, currency:'USD' },
    client:{ name:'Riverside Developments', email:'contact@riverside.dev', phone:'+91-44-0000-1111' },
    owner:bob._id,
    members:[
      { user:alice._id, role:'manager'    },
      { user:carol._id, role:'engineer'   },
      { user:dave._id,  role:'contractor' },
      { user:frank._id, role:'engineer'   },
      { user:grace._id, role:'viewer'     },
      { user:eve._id,   role:'viewer'     },
    ],
    phases:[
      { name:'Foundation & Excavation', order:1, startDate:new Date('2025-01-06'), endDate:new Date('2025-04-25'), progress:100, status:'completed',   color:'#1D9E75' },
      { name:'Structural Steel',        order:2, startDate:new Date('2025-04-07'), endDate:new Date('2025-06-27'), progress:75,  status:'in_progress', color:'#185FA5' },
      { name:'MEP Rough-in',            order:3, startDate:new Date('2025-05-05'), endDate:new Date('2025-07-25'), progress:45,  status:'in_progress', color:'#BA7517' },
      { name:'Exterior Envelope',       order:4, startDate:new Date('2025-05-12'), endDate:new Date('2025-08-08'), progress:41,  status:'in_progress', color:'#D85A30' },
      { name:'Interior Finishes',       order:5, startDate:new Date('2025-07-07'), endDate:new Date('2025-10-10'), progress:12,  status:'in_progress', color:'#534AB7' },
      { name:'Landscaping & Site',      order:6, startDate:new Date('2025-09-22'), endDate:new Date('2025-11-14'), progress:0,   status:'not_started', color:'#3B6D11' },
    ],
    progress:45, tags:['high-rise','mixed-use','phase-2'],
  });
  const phases = project.phases;
  console.log(`   Created: ${project.name}`);

  // ── Tasks ──────────────────────────────────────────────────────────────────
  console.log('\n✅ Creating tasks…');
  const taskDefs = [
    { name:'Excavation',           ph:0, start:'2025-01-06', end:'2025-02-14', bl_end:'2025-02-14', prog:100, status:'completed',   priority:'high',     who:carol },
    { name:'Foundation pour',      ph:0, start:'2025-02-17', end:'2025-03-28', bl_end:'2025-03-28', prog:100, status:'completed',   priority:'high',     who:dave  },
    { name:'Basement walls',       ph:0, start:'2025-03-31', end:'2025-04-25', bl_end:'2025-04-25', prog:100, status:'completed',   priority:'medium',   who:dave  },
    { name:'Steel frame F1–10',    ph:1, start:'2025-04-07', end:'2025-05-09', bl_end:'2025-05-09', prog:100, status:'completed',   priority:'critical', who:dave  },
    { name:'Steel frame F11–20',   ph:1, start:'2025-05-12', end:'2025-06-20', bl_end:'2025-06-13', prog:85,  status:'in_progress', priority:'critical', who:dave  },
    { name:'Concrete decks 11–20', ph:1, start:'2025-05-19', end:'2025-06-27', bl_end:'2025-06-27', prog:60,  status:'in_progress', priority:'high',     who:carol },
    { name:'Plumbing rough-in',    ph:2, start:'2025-05-05', end:'2025-07-11', bl_end:'2025-07-11', prog:65,  status:'in_progress', priority:'high',     who:dave  },
    { name:'HVAC ductwork',        ph:2, start:'2025-05-19', end:'2025-07-25', bl_end:'2025-07-18', prog:45,  status:'at_risk',     priority:'high',     who:dave  },
    { name:'Electrical rough-in',  ph:2, start:'2025-06-02', end:'2025-07-25', bl_end:'2025-07-18', prog:30,  status:'at_risk',     priority:'high',     who:dave  },
    { name:'Curtain wall F1–7',    ph:3, start:'2025-05-12', end:'2025-06-13', bl_end:'2025-06-13', prog:90,  status:'in_progress', priority:'high',     who:dave  },
    { name:'Curtain wall F8–12',   ph:3, start:'2025-06-02', end:'2025-07-18', bl_end:'2025-07-11', prog:20,  status:'delayed',     priority:'high',     who:dave  },
    { name:'Roofing system',       ph:3, start:'2025-07-14', end:'2025-08-08', bl_end:'2025-08-08', prog:0,   status:'not_started', priority:'medium',   who:dave  },
    { name:'Drywall & framing',    ph:4, start:'2025-07-07', end:'2025-08-29', bl_end:'2025-08-29', prog:10,  status:'in_progress', priority:'medium',   who:dave  },
    { name:'Flooring install',     ph:4, start:'2025-08-11', end:'2025-09-26', bl_end:'2025-09-26', prog:0,   status:'not_started', priority:'medium',   who:dave  },
    { name:'Painting & finishes',  ph:4, start:'2025-09-01', end:'2025-10-10', bl_end:'2025-10-10', prog:0,   status:'not_started', priority:'low',      who:dave  },
    { name:'Elevator installation',ph:4, start:'2025-08-04', end:'2025-11-07', bl_end:'2025-11-07', prog:0,   status:'not_started', priority:'high',     who:dave  },
    { name:'Landscaping',          ph:5, start:'2025-09-22', end:'2025-10-31', bl_end:'2025-10-31', prog:0,   status:'not_started', priority:'low',      who:dave  },
    { name:'Site paving',          ph:5, start:'2025-10-06', end:'2025-11-14', bl_end:'2025-11-14', prog:0,   status:'not_started', priority:'low',      who:dave  },
  ];
  const tasks = await Task.insertMany(taskDefs.map(t=>({
    name:t.name, phaseName:phases[t.ph].name, phase:phases[t.ph]._id, project:project._id,
    startDate:new Date(t.start), endDate:new Date(t.end),
    baselineStartDate:new Date(t.start), baselineEndDate:new Date(t.bl_end),
    progress:t.prog, status:t.status, priority:t.priority,
    assignedTo:[t.who._id], createdBy:bob._id,
  })));
  console.log(`   Created ${tasks.length} tasks`);

  // ── Labor ──────────────────────────────────────────────────────────────────
  console.log('\n👷 Creating labor registry…');
  await Labor.insertMany([
    { name:'Carlos Mendez', employeeId:'EMP-001', trade:'crane_operator',    role:'Lead Crane Operator',  company:'LiftTech',      hourlyRate:75, overtimeRate:112, skills:['tower crane','mobile crane','rigging'], isActive:true },
    { name:'Sarah Okafor',  employeeId:'EMP-002', trade:'electrician',       role:'Licensed Electrician', company:'PowerTech',     hourlyRate:65, overtimeRate:97,  skills:['high voltage','panel installation','conduit'], certifications:[{name:'LV Electrical Licence',expiresAt:new Date('2026-06-01')}], isActive:true },
    { name:'Raj Patel',     employeeId:'EMP-003', trade:'plumber',           role:'Plumbing Foreman',     company:'PipeRight',     hourlyRate:60, overtimeRate:90,  skills:['copper piping','DWV','fire suppression'], isActive:true },
    { name:'Mike Torres',   employeeId:'EMP-004', trade:'concrete_finisher', role:'Concrete Lead',        company:'Concrete Works',hourlyRate:55, overtimeRate:82,  skills:['formwork','finishing','pumping'], currentProject:project._id, isActive:true },
    { name:'Anna Kowalski', employeeId:'EMP-005', trade:'steel_erector',     role:'Steel Erector',        company:'IronBuild',     hourlyRate:70, overtimeRate:105, skills:['structural steel','welding','bolt-up'], currentProject:project._id, isActive:true },
    { name:'James Liu',     employeeId:'EMP-006', trade:'safety_officer',    role:'Site Safety Officer',  company:'BuildTrack',    hourlyRate:80, overtimeRate:120, skills:['HSE','first aid','incident investigation','OSHA'], isActive:true },
    { name:'Maria Santos',  employeeId:'EMP-007', trade:'foreman',           role:'Site Foreman',         company:'Riverside LLC', hourlyRate:85, overtimeRate:127, skills:['scheduling','crew management','quality control'], currentProject:project._id, isActive:true },
    { name:'Tom Bradley',   employeeId:'EMP-008', trade:'hvac_tech',         role:'HVAC Technician',      company:'MechServ',      hourlyRate:62, overtimeRate:93,  skills:['ductwork','chillers','BMS'], currentProject:project._id, isActive:true },
  ]);
  console.log('   8 workers added');

  // ── Equipment ──────────────────────────────────────────────────────────────
  console.log('\n🚜 Creating equipment registry…');
  await Equipment.insertMany([
    { name:'CAT 320 Excavator',              assetId:'EQ-001', category:'excavator',      make:'Caterpillar', model:'320',   year:2021, status:'in_use',     hourlyRate:180, dailyRate:1200, currentProject:project._id, nextMaintenanceDate:new Date('2025-07-15'), location:'Site — North excavation' },
    { name:'Liebherr Tower Crane EC-H',      assetId:'EQ-002', category:'crane',          make:'Liebherr',    model:'EC-H',  year:2020, status:'in_use',     hourlyRate:350, dailyRate:2400, currentProject:project._id, location:'Level 18 — Central' },
    { name:'Putzmeister 52M Concrete Pump',  assetId:'EQ-003', category:'concrete_pump',  make:'Putzmeister', model:'52M',   year:2022, status:'available',  hourlyRate:200, dailyRate:1400, location:'Equipment yard' },
    { name:'Caterpillar 500kVA Generator',   assetId:'EQ-004', category:'generator',      make:'Caterpillar', model:'C15',   year:2019, status:'in_use',     hourlyRate:45,  dailyRate:320,  currentProject:project._id },
    { name:'Kwikstage Scaffold Set A',       assetId:'EQ-005', category:'scaffold',       make:'SGB',         model:'Kwikstage', status:'in_use',     dailyRate:150,  hourlyRate:20,  currentProject:project._id },
    { name:'CAT 950M Wheel Loader',          assetId:'EQ-006', category:'loader',         make:'Caterpillar', model:'950M',  year:2020, status:'maintenance',hourlyRate:140, dailyRate:950,  nextMaintenanceDate:new Date('2025-06-10') },
    { name:'Hilti DD 350-CA Core Drill',     assetId:'EQ-007', category:'drill',          make:'Hilti',       model:'DD350', year:2023, status:'available',  hourlyRate:25,  dailyRate:160 },
  ]);
  console.log('   7 equipment assets added');

  // ── Materials ──────────────────────────────────────────────────────────────
  console.log('\n📦 Creating bill of materials…');
  await Material.insertMany([
    { name:'Structural steel I-beams',  sku:'STL-001', category:'steel',     unit:'tonnes', unitCost:850,  project:project._id, phaseName:phases[1].name, phase:phases[1]._id, quantityRequired:180, quantityOrdered:180, quantityReceived:120, leadTimeDays:30, requiredByDate:new Date('2025-07-15'), orderByDate:new Date('2025-06-15'), procurementStatus:'partial',     supplier:{name:'SteelCo Ltd',contact:'+1-555-0101',email:'orders@steelco.com'} },
    { name:'Ready-mix concrete C40',    sku:'CON-001', category:'concrete',  unit:'m³',     unitCost:95,   project:project._id, phaseName:phases[1].name, phase:phases[1]._id, quantityRequired:2400, quantityOrdered:1200, quantityReceived:1200, leadTimeDays:2, requiredByDate:new Date('2025-08-01'), procurementStatus:'partial' },
    { name:'Curtain wall glass panels', sku:'GLS-001', category:'glass',     unit:'panels', unitCost:1200, project:project._id, phaseName:phases[3].name, phase:phases[3]._id, quantityRequired:480,  quantityOrdered:0,    quantityReceived:0,    leadTimeDays:45, requiredByDate:new Date('2025-07-28'), orderByDate:new Date('2025-06-13'), procurementStatus:'not_ordered', supplier:{name:'GlazeTech',contact:'+1-555-0202'} },
    { name:'HVAC galvanised ductwork',  sku:'HVA-001', category:'electrical',unit:'linear_m',unitCost:45,  project:project._id, phaseName:phases[2].name, phase:phases[2]._id, quantityRequired:3200, quantityOrdered:1600, quantityReceived:800,  leadTimeDays:21, requiredByDate:new Date('2025-07-20'), procurementStatus:'ordered' },
    { name:'Reinforcing rebar D20',     sku:'RBR-001', category:'steel',     unit:'tonnes', unitCost:720,  project:project._id, phaseName:phases[1].name, phase:phases[1]._id, quantityRequired:95,   quantityOrdered:95,   quantityReceived:95,   leadTimeDays:14, procurementStatus:'delivered' },
    { name:'Rigid insulation boards',   sku:'INS-001', category:'insulation',unit:'m²',     unitCost:22,   project:project._id, phaseName:phases[4].name, phase:phases[4]._id, quantityRequired:8500, quantityOrdered:0,    quantityReceived:0,    leadTimeDays:14, requiredByDate:new Date('2025-09-15'), orderByDate:new Date('2025-09-01'), procurementStatus:'not_ordered' },
    { name:'Fire suppression heads',    sku:'FIR-001', category:'plumbing',  unit:'units',  unitCost:85,   project:project._id, phaseName:phases[2].name, phase:phases[2]._id, quantityRequired:420,  quantityOrdered:0,    quantityReceived:0,    leadTimeDays:21, requiredByDate:new Date('2025-08-04'), orderByDate:new Date('2025-07-14'), procurementStatus:'not_ordered', supplier:{name:'FireSafe Ltd'} },
  ]);
  console.log('   7 BOM items added');

  // ── Permits ────────────────────────────────────────────────────────────────
  console.log('\n📋 Creating permits…');
  await Permit.insertMany([
    { project:project._id, name:'Building Permit — Tower Phase 2', type:'building',     status:'approved',  authority:'Chennai Metropolitan Development Authority', referenceNo:'BLD-2025-0412', approvedAt:new Date('2025-01-15'), expiresAt:new Date('2026-01-15'), fee:12500, createdBy:bob._id, checklist:[{label:'Structural drawings submitted',checked:true},{label:'Fire safety plan approved',checked:true},{label:'Environmental clearance obtained',checked:true}] },
    { project:project._id, name:'Environmental Clearance',         type:'environmental',status:'approved',  authority:'TN Pollution Control Board',                 referenceNo:'ENV-2025-0089', approvedAt:new Date('2025-01-10'), expiresAt:new Date('2025-12-31'), fee:5000,  createdBy:bob._id, checklist:[{label:'EIA report submitted',checked:true},{label:'Public consultation completed',checked:true},{label:'Mitigation plan filed',checked:false}] },
    { project:project._id, name:'Crane Operation Permit',          type:'mechanical',   status:'approved',  authority:'Chief Inspector of Factories',               referenceNo:'CRN-2025-0221', approvedAt:new Date('2025-04-01'), expiresAt:new Date('2025-10-01'), fee:2200,  createdBy:bob._id, checklist:[{label:'Crane inspection certificate',checked:true},{label:'Operator licence verified',checked:true}] },
    { project:project._id, name:'Electrical Rough-in Permit',      type:'electrical',   status:'submitted', authority:'TANGEDCO',                                   referenceNo:'ELC-2025-0318', submittedAt:new Date('2025-05-20'), fee:1800, createdBy:carol._id, checklist:[{label:'Single line diagram submitted',checked:true},{label:'Load calculation sheet',checked:false},{label:'Earthing design approved',checked:false}] },
  ]);
  console.log('   4 permits added');

  // ── Weather Logs ───────────────────────────────────────────────────────────
  console.log('\n🌤  Creating weather logs…');
  const weatherSamples = [
    { cond:'sunny',        high:35, low:26, wind:18, rain:0,  workable:true,  count:142, done:['Poured concrete floors 19-20','Steel erection floor 21'], issues:[] },
    { cond:'partly_cloudy',high:33, low:25, wind:22, rain:0,  workable:true,  count:138, done:['Curtain wall F1–F7 80% complete'], issues:[] },
    { cond:'heavy_rain',   high:28, low:22, wind:35, rain:42, workable:false, count:0,   done:[], issues:['Waterproofing inspection required level B2'], reason:'Heavy rainfall 42mm > 25mm threshold — crane ops suspended' },
    { cond:'cloudy',       high:30, low:24, wind:20, rain:5,  workable:true,  count:135, done:['MEP rough-in floors 12-14'], issues:[] },
    { cond:'sunny',        high:36, low:28, wind:15, rain:0,  workable:true,  count:145, done:['Rebar installation levels 22-23'], issues:[] },
    { cond:'high_winds',   high:32, low:25, wind:65, rain:0,  workable:false, count:40,  done:[], issues:['Scaffold inspection required after wind event'], reason:'Wind 65 km/h exceeded crane limit (50 km/h)' },
    { cond:'clear',        high:34, low:26, wind:12, rain:0,  workable:true,  count:142, done:['Electrical distribution floors 10-12','Safety audit Zone C'], issues:[] },
  ];
  const today = new Date();
  for (let i=0; i<weatherSamples.length; i++) {
    const w = weatherSamples[i];
    const date = new Date(today); date.setDate(date.getDate() - (6-i));
    await WeatherLog.create({ project:project._id, date, conditions:w.cond, temperature:{high:w.high,low:w.low}, windSpeed:w.wind, precipitation:w.rain, workable:w.workable, delayReason:w.reason||'', workerCount:w.count, activitiesCompleted:w.done, issues:w.issues, loggedBy:carol._id, source:'manual' });
  }
  console.log('   7 weather logs added');

  // ── RFIs ──────────────────────────────────────────────────────────────────
  console.log('\n💬 Creating RFIs…');
  await RFI.insertMany([
    { project:project._id, rfiNumber:'RFI-0001', title:'Steel connection detail floor 15 — beam to column', description:'The structural drawings show conflicting connection details at grid F/15. Please clarify which detail takes precedence for the moment connection.', status:'answered', priority:'high', submittedBy:carol._id, assignedTo:bob._id, dueDate:new Date('2025-05-20'), answeredAt:new Date('2025-05-18'), discipline:'Structural', drawingRef:'S-201', responses:[{author:bob._id, text:'Use Detail 3B per RFI response from structural engineer. Issued addendum drawing S-201-REV2.', createdAt:new Date('2025-05-18')}], scheduleImpact:{hasImpact:false,days:0}, costImpact:{hasImpact:false,amount:0} },
    { project:project._id, rfiNumber:'RFI-0002', title:'Curtain wall anchor spacing at floor 8 spandrel', description:'The curtain wall shop drawings show 600mm anchor spacing but contract documents show 400mm. Which governs?', status:'open', priority:'urgent', submittedBy:dave._id, assignedTo:carol._id, dueDate:new Date('2025-06-08'), discipline:'Architectural', drawingRef:'A-405', scheduleImpact:{hasImpact:true,days:5,description:'Delay in curtain wall installation pending clarification'}, costImpact:{hasImpact:true,amount:12000} },
    { project:project._id, rfiNumber:'RFI-0003', title:'HVAC duct routing conflict with structural beam grid H', description:'Proposed HVAC route on floor 12 conflicts with a 600mm deep transfer beam. Alternative routing needed.', status:'pending_review', priority:'high', submittedBy:carol._id, dueDate:new Date('2025-06-15'), discipline:'MEP', scheduleImpact:{hasImpact:true,days:3}, costImpact:{hasImpact:false,amount:0} },
  ]);
  console.log('   3 RFIs added');

  // ── Change Orders ──────────────────────────────────────────────────────────
  console.log('\n📝 Creating change orders…');
  await ChangeOrder.insertMany([
    { project:project._id, coNumber:'CO-0001', title:'Additional waterproofing — basement levels B1 & B2', description:'Client requested upgraded crystalline waterproofing system for basement levels due to high water table discovered during excavation.', status:'approved', type:'addition', submittedBy:bob._id, approvedBy:alice._id, approvedAt:new Date('2025-03-15'), costImpact:85000, scheduleImpactDays:5, recalculateSchedule:false, lineItems:[{description:'Crystalline waterproofing material',quantity:2400,unit:'m²',unitCost:25,totalCost:60000},{description:'Application labour',quantity:320,unit:'hrs',unitCost:78,totalCost:24960}] },
    { project:project._id, coNumber:'CO-0002', title:'Curtain wall delivery delay — scope adjustment', description:'Curtain wall supplier cannot meet original delivery. Scope adjusted to allow phased delivery and installation to avoid complete stoppage.', status:'submitted', type:'scope_change', submittedBy:carol._id, costImpact:18000, scheduleImpactDays:7, recalculateSchedule:true, lineItems:[{description:'Phased delivery premium',quantity:1,unit:'ls',unitCost:18000,totalCost:18000}] },
  ]);
  console.log('   2 change orders added');

  // ── Lookahead Tasks ────────────────────────────────────────────────────────
  console.log('\n📌 Creating lookahead tasks…');
  const nextMonday = new Date(); nextMonday.setDate(nextMonday.getDate() + (1+(7-nextMonday.getDay()))%7 || 7);
  await LookaheadTask.insertMany([
    { project:project._id, title:'Complete steel erection floors 19-21', plannedDate:nextMonday, duration:3, status:'ready', priority:'critical', percentComplete:0, assignedTo:[dave._id], constraints:[] },
    { project:project._id, title:'MEP rough-in floors 12-14 — plumbing', plannedDate:new Date(nextMonday.getTime()+86400000), duration:2, status:'in_progress', priority:'high', percentComplete:40, assignedTo:[carol._id], constraints:[{type:'material',description:'Plumbing fittings delivery expected Monday',resolved:false}] },
    { project:project._id, title:'Curtain wall installation floors 5-7', plannedDate:new Date(nextMonday.getTime()+2*86400000), duration:5, status:'blocked', priority:'high', percentComplete:0, assignedTo:[dave._id], constraints:[{type:'permit',description:'RFI-0002 anchor spacing must be resolved before proceeding',resolved:false},{type:'material',description:'Glass panels partial delivery only — 60 of 120 units received',resolved:false}] },
    { project:project._id, title:'Level 15-16 formwork preparation', plannedDate:new Date(nextMonday.getTime()+86400000), duration:2, status:'ready', priority:'medium', percentComplete:0, assignedTo:[carol._id], constraints:[] },
    { project:project._id, title:'Safety inspection — Zone D scaffolding', plannedDate:nextMonday, duration:1, status:'ready', priority:'critical', percentComplete:0, constraints:[] },
    { project:project._id, title:'Electrical conduit installation — Floor 10', plannedDate:new Date(nextMonday.getTime()+3*86400000), duration:3, status:'backlog', priority:'medium', percentComplete:0, assignedTo:[carol._id], constraints:[{type:'access',description:'Zone B access requires safety scaffold sign-off',resolved:false}] },
  ]);
  console.log('   6 lookahead tasks added');

  // ── Audit log entry ────────────────────────────────────────────────────────
  await AuditLog.create({ actor:superAdmin._id, actorName:'Super Admin', actorRole:'super_admin', action:'system.seed', resource:'system', resourceName:'Database seed', status:'success' });

  // ── Summary ────────────────────────────────────────────────────────────────
  console.log('\n' + '═'.repeat(55));
  console.log('✅  BUILD TRACK PRO — DATABASE SEEDED SUCCESSFULLY');
  console.log('═'.repeat(55));
  console.log('\n📧 Test accounts (password: Admin@1234):\n');
  const accounts = [
    ['Super Admin',     'superadmin@buildtrack.com', 'Full system access'],
    ['Admin',           'alice@buildtrack.com',      'User + role + project management'],
    ['Project Manager', 'bob@buildtrack.com',        'Manage projects, tasks, reports'],
    ['Site Engineer',   'carol@buildtrack.com',      'Update tasks, view projects'],
    ['Contractor',      'dave@buildtrack.com',       'Update own tasks only'],
    ['Viewer',          'eve@buildtrack.com',        'Read-only'],
    ['QA Inspector',    'frank@buildtrack.com',      'Update tasks + export reports'],
    ['Finance Reviewer','grace@buildtrack.com',      'Advanced reports only'],
  ];
  accounts.forEach(([role, email, cap]) => {
    console.log(`  ${role.padEnd(18)} ${email.padEnd(35)} ${cap}`);
  });
  console.log('\n📊 Data summary:');
  console.log(`  Roles: ${SYSTEM_ROLE_DEFS.length} · Users: 8 · Tasks: ${taskDefs.length}`);
  console.log(`  Labor: 8 · Equipment: 7 · Materials: 7`);
  console.log(`  Permits: 4 · RFIs: 3 · Change Orders: 2`);
  console.log(`  Weather logs: 7 · Lookahead tasks: 6`);
  console.log('\n🚀 Run: npm run dev — open http://localhost:3000\n');

  await mongoose.disconnect();
}

seed().catch(e => { console.error('Seed failed:', e); process.exit(1); });
