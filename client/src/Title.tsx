import './Title.css'
import TitleLogo from './TitleLogo'

type Factory = {
  factoryId: number
  factoryName: string
}

type TitleProps = {
  loginMessage: string
  factories: Factory[]
  selectedFactory: Factory | null
  onFactorySelect: (factory: Factory) => void
}

function Title({ loginMessage, factories, selectedFactory, onFactorySelect }: TitleProps) {
  return (
    <div className="title-body">
      <div className="title-logo-wrapper">
        <TitleLogo />
      </div>
      <img src="spot.gif" className="title-image" alt="Spot"/>
      {factories.length > 0 ? (
        <div className="title-factory-list" role="list" aria-label="工場一覧">
          {factories.map((factory) => (
            <button
              key={factory.factoryId}
              type="button"
              className={`title-factory-item${
                selectedFactory?.factoryId === factory.factoryId ? ' is-selected' : ''
              }`}
              onClick={() => onFactorySelect(factory)}
            >
              {factory.factoryName}
            </button>
          ))}
        </div>
      ) : null}
      <div className="title-status">{loginMessage}</div>
    </div>
  )
}

export default Title
