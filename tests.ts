import { matchTests } from './network/test'
import { weaponTests } from './weapons/test'
import { physicsTests } from './physics/test'
physicsTests()
console.log('Physics passed')
weaponTests()
console.log('Weapons passed')
matchTests()
console.log('Match and bots passed')
