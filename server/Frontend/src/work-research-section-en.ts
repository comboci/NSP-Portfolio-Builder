// English presentation of the 18 built-in Work research sections. The seed and
// reference identities stay untouched. No user or imported text is mapped here.
type SectionCopy=readonly [goal:string, layout:string, required:string];

export const workResearchSectionEnglish:Readonly<Record<string,SectionCopy>>={
 'SEC-01':['Identify the edition and intended audience.','An A4 cover with an authorized image and a publication identifier.','Logo, authorized image, title, date and edition.'],
 'SEC-02':['Define the hotel’s problem and NSP’s role.','A one-page layout with three blocks: experience, operations and economics.','Approved company description, geographic coverage, contractual role and verifiable statistics.'],
 'SEC-03':['Clarify the scope and prerequisites.','A matrix showing spaces, applicable systems and delivery status.','Available solutions, partner responsibilities and items outside scope.'],
 'SEC-04':['Show how room controls shape the guest experience.','A storyboard from check-in to check-out, including exceptions.','Actual sequences, switches and sensors, manual controls, DND/MUR and offline behavior.'],
 'SEC-05':['Show the command path and system boundaries.','A typical room plan alongside a diagram of controllers, the bus, loads and external systems.','Approved drawing, controller model, loads, protocol version and fault limits.'],
 'SEC-06':['Describe in-room capabilities and the content distribution network.','A content delivery diagram with a three-step casting example.','Network, TV model, content rights, PMS, session cleanup and compatibility.'],
 'SEC-07':['Connect control functions with architecture and selectable finishes.','A material sample page and a matrix of scenes, loads and interfaces.','Approved models and finishes, compatible dimmers and drivers, motors and installation details.'],
 'SEC-08':['Describe uses by space and type of control.','A zoning plan and a table of spaces, uses and controls.','Plans for lobby, corridors, restaurant and meeting rooms; zone types and system responsibilities.'],
 'SEC-09':['Explain what operators can see and control, including data and alerts.','A dashboard view with a status legend and an integration matrix.','Actual screenshots, data and alerts, access type, hosting location and BMS version.'],
 'SEC-10':['Calculate scenario-based results and document how they were obtained.','A page showing the method and scenarios, with an assumptions table.','kWh, tariffs, occupancy, climate, CAPEX, OPEX and the comparison baseline.'],
 'SEC-11':['Substantiate scope and results with a documented project.','A spread covering the problem, implementation, roles, outcomes and measurement method.','Permission to use names and images, dates, roles, handover records and outcome data.'],
 'SEC-12':['Clarify responsibilities and the handover process.','A timeline and a table of deliverables, owners and acceptance criteria.','Approved process, FAT/SAT, training, warranty and SLA.'],
 'SEC-13':['Make interfaces and failure behavior auditable.','An interface appendix covering versions, data direction, ownership, tests and outage behavior.','Interface list, tests for each model and version, access controls, backup and privacy.'],
 'SEC-14':['Make it easy to check models, capacity and compatibility.','An equipment card with model, application, specifications and a datasheet link.','Datasheet, SKU, availability, image, standards and warranty.'],
 'SEC-15':['Explain rollout stages and constraints while keeping service running.','A comparison with new construction, showing floor-by-floor phases and rollback points.','Outage plan, pilot test, existing drawings, a reference project and a rollback plan.'],
 'SEC-16':['Describe guest and staff access workflows.','An issuance and revocation flow beside a table of roles and zones.','Lock manufacturer, version, credential type, logs and outage behavior.'],
 'SEC-17':['Show how to compare and manage a portfolio of properties.','A property, floor and room hierarchy with comparable KPIs.','A deployment example, data separation, meters and the normalization method.'],
 'SEC-18':['Turn a portfolio review into a request for a meeting or site visit.','A contact page and a list of inputs for the discovery meeting.','Official contact channel, designated responder and initial documents needed.'],
};
