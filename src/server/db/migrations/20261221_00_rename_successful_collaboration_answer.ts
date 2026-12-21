import { Migration } from '../connection'

// the option id of question 24 was misspelled; answers and their history snapshots move to the fixed id
const rename = (from: string, to: string) => `
  UPDATE entries
  SET data = replace(data::text, '"${from}"', '"${to}"')::jsonb
  WHERE data::text LIKE '%"${from}"%'
`

export const up: Migration = async ({ context: queryInterface }) => {
  await queryInterface.sequelize.query(rename('succefultCollaboration', 'successfulCollaboration'))
}

// also turns the answers that were saved with the fixed spelling before this migration back into the old one
export const down: Migration = async ({ context: queryInterface }) => {
  await queryInterface.sequelize.query(rename('successfulCollaboration', 'succefultCollaboration'))
}
