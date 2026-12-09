import React, { useEffect } from 'react'
import EventCard from '../components/EventCard';

const SpecificEventPage = ({ specificEventsProp, eventType, activeCategory, activeDepartment }) => {
  const [specificEvents, setSpecificEvents] = React.useState([]);
  useEffect(
    () => {
      setSpecificEvents(specificEventsProp);
    })

  // Scroll to the top on page load
  useEffect(() => {
    window.scrollTo({
      top: 0,
      behavior: 'instant', // Smooth scrolling effect
    });
  }, []); // Empty dependency array ensures it runs only on component mount

  const isCentralEvents = activeCategory === 'central';

  return (
    <>
      <div className='specific-event-main' >
        <div>
          <h1 className='pt-4 event-h1s text-center fs-3'>{eventType}</h1>
        </div>
        <hr className='event-hr' />
        {specificEvents.length === 0 && (
          <p className='text-center text-secondary py-5'>Events in this category will be announced soon.</p>
        )}
        <div className={`event-cards-grid ${isCentralEvents ? 'central-events-grid' : ''}`} >
          {
            specificEvents.map((event) => (
              <div className='event-card-item' key={event.id}>
                <EventCard
                  event={event}
                  category={activeCategory}
                  activeDepartment={activeDepartment}
                />
              </div>
            ))
          }
        </div>
      </div>
    </>
  )
}

export default SpecificEventPage