import Survey from './Survey'
import Question from './Question'
import Result from './Result'
import User from './User'
import Entry from './Entry'
import Cache from './Cache'
import ControlReport from './controlReport'
import ControlReportTemplate from './controlReportTemplate'
import EntryStateChange from './EntryStateChange'

import Warning from './Warning'

Question.belongsTo(Survey)
Survey.hasMany(Question)

Result.belongsTo(Survey)
Survey.hasMany(Result)

Entry.belongsTo(Survey)
Survey.hasMany(Entry)
Entry.belongsTo(User)
User.hasMany(Entry)
Entry.belongsTo(User, { as: 'owner', foreignKey: 'ownerId' })

Entry.hasMany(ControlReport, { foreignKey: 'entryId', as: 'controlReports' })
ControlReport.belongsTo(Entry, { foreignKey: 'entryId' })

Entry.hasMany(EntryStateChange, { foreignKey: 'entryId', as: 'stateChanges' })
EntryStateChange.belongsTo(Entry, { foreignKey: 'entryId' })

export { Survey, Question, Result, User, Entry, Warning, Cache, ControlReport, ControlReportTemplate, EntryStateChange }
