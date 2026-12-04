import EmberRouter from '@embroider/router'
import { addRoutes } from 'kolay'
import config from 'docs-app/config/environment'

export default class Router extends EmberRouter {
  location = config.locationType
  rootURL = config.rootURL
}

Router.map(function () {
  // The live demo of the site (ADR 0075). The site shows it in a frame.
  this.route('demo')
  addRoutes(this)
})
