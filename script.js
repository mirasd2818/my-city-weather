//cache lifetime mentioned in the project to 30 min
const CACHE_LIFETIME = 30 * 60 * 1000;

//page elements
const searchForm = document.getElementById("search-form");
const cityInput = document.getElementById("city-input");
const searchButton = document.getElementById("search-button");
const message = document.getElementById("message");
const citySection = document.getElementById("city-section");
const cityList = document.getElementById("city-list");
const currentCard = document.getElementById("current-card");
const forecastSection = document.getElementById("forecast-section");
const forecastList = document.getElementById("forecast-list");

//weather staus codes table
const weatherCodes = [
  { codes: [0], text: "صاف", icon: "☀️" },
  { codes: [1, 2], text: "تا حدی ابری", icon: "🌤️" },
  { codes: [3], text: "ابری", icon: "☁️" },
  { codes: [45, 48], text: "مه آلود", icon: "🌫️" },
  { codes: [51, 53, 55, 56, 57], text: "باران سبک", icon: "🌦️" },
  { codes: [61, 63, 65, 66, 67], text: "باران", icon: "🌧️" },
  { codes: [71, 73, 75, 77], text: "برف", icon: "❄️" },
  { codes: [80, 81, 82], text: " باران سنگین", icon: "☔" },
  { codes: [85, 86], text: "برف سنگین", icon: "🌨️" },
  { codes: [95, 96, 99], text: "رعد و برق", icon: "⛈️" },
];

//finding persian description and icon of a weather status code
function getWeatherInfo(code) {
  for (const item of weatherCodes) {
    if (item.codes.includes(code)) {
      return item;
    }
  }
  //handling unavailable status code
  return { text: "نامشخص", icon: "❔" };
}

//rounding to nearest integer number and writing in persian
function toPersianNumber(value) {
  const rounded = Math.round(value);
  //preventing showing "-0" number
  return (rounded === 0 ? 0 : rounded).toLocaleString("fa-IR");
}

//writing tempretaures to celsius, placing "-" if value not available
function formatTemperature(value) {
  if (value === null || value === undefined) {
    return "-";
  }
  return toPersianNumber(value) + "°C";
}

//showing a message as an "info" or an "error"
function showMessage(text, type) {
  message.textContent = text;
  message.className = "message " + type;
}


//hiding messages section from font-end
function hideMessage() {
  message.textContent = "";
  message.className = "message hidden";
}

//hiding former results of a new search
function hideResults() {
  citySection.classList.add("hidden");
  currentCard.classList.add("hidden");
  forecastSection.classList.add("hidden");
}

//deactivating seaarch button in wait time(to prevent user_isde multiple requesting and attacks)
function setLoading(isLoading) {
  searchButton.disabled = isLoading;
}

//recieving adderess with "fetch" and returning JSON response;providing persian message for each error
async function getJson(url) {
  let response;
  try {
      response = await fetch(url);
  } catch (error) {
  // fetch when server is not available
  throw new Error("اتصال به سرور غیر ممکن است.اتصالتان را بررسی و دوباره تلاش نمایید");
  }
  
//server error response(e.g :404)
if (!response.ok) {
   throw new Error("سرور قادر به پاسخ نیست (کد " + toPersianNumber(response.status) + "). لطفاً بعدا دوباره تلاش نمایید.");
}

//preventing showing english messsage to user when JSON response is not correct 
 try {
    return await response.json();
  } 
  catch (error) {
    throw new Error(" پاسخ سرور غیر قابل خواندن است.لطفا بعدا تلاش نمایید");
  }
}

//city name search with first interface
async function searchCity(cityName) {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cityName)}&count=5&language=fa`; 

  hideResults();
  showMessage(" در حال یافتن شهر های موجود.لطفا شکیبا باشید..." , "info");
  setLoading(true);

  try {

  const data = await getJson(url);

  //when city is not found,response is 200 but results section is null
  if (!data.results || data.results.length === 0) {
     showMessage("هیچ شهری پیدا نشد", "error");
     return;
   }
   
   //when only one city is found
   if (data.results.length === 1) {
       await showWeather(data.results[0]);
   }
   //when multiple cities with o similar name are available
   else {
     hideMessage();
     showCityList(data.results);
   }

  }catch (error) {
      showMessage(error.message, "error");
   } finally {
      setLoading(false);
   }
}
  
//preparing cities list for user selecting
function showCityList(cities) {
  cityList.innerHTML = "";

  for (const city of cities) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "city-option";

    const name = document.createElement("strong");
    name.textContent = city.name;

    //county and country
    const place = document.createElement("span");
    place.textContent = [city.admin1, city.country].filter(Boolean).join("، ");

    button.append(name, place);

    //clicking on each option for showing forecast
     button.addEventListener("click", async function () {
      try {
        await showWeather(city);
      } catch (error) {
        showMessage("نمایش هوای این شهر ممکن نیست. لطفاً مجددا تلاش نمایید.", "error");
      }
    });

    const item = document.createElement("li");
    item.appendChild(button);
    cityList.appendChild(item);
  }

  citySection.classList.remove("hidden");
}

//saving key in localstroge from city coordination
function getCacheKey(city) {
  return "weather_" + city.latitude + "_" + city.longitude;
}

//parsing saved data,returning null if data corrupted or not available
function readCache(key) {
  try {
    const saved = JSON.parse(localStorage.getItem(key));
   
    //ignoring data with unapporporiate structure
    if (saved && saved.time && saved.data && saved.data.current && saved.data.daily) {
      return saved;
    }
    } catch (error) {
        //considering unavailable or damaged data as null
    }
    return null;
}

//saving second user-interface with its recving time
function saveCache(key, data) {
  try {
    localStorage.setItem(key, JSON.stringify({ time: Date.now(), data: data }));
  } catch (error) {
     //forecast is shown even cache is full,just it wont be saved! 
  }
}

//recieving weather of selected city from cache or second interface
async function showWeather(city) {
  const key = getCacheKey(city);
  const saved = readCache(key);

  hideResults();
  // using cache and providing from new request for results saved in cache for less than 30mins
   if (saved && Date.now() - saved.time < CACHE_LIFETIME) {
    const minutes = Math.floor((Date.now() - saved.time) / 60000);
    const ago = minutes === 0 ? "کمتر از یک دقیقه" : toPersianNumber(minutes) + " دقیقه";

    showCurrent(city, saved.data.current);
    showForecast(saved.data.daily);
    showMessage("این اطلاعات از حافظه‌ی موقتی دریافت شده و " + ago + " پیش گرفته شده است.", "info");
    return;
  }

  const url = `https://api.open-meteo.com/v1/forecast?latitude=${city.latitude}&longitude=${city.longitude}&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=7`;

  showMessage("در حال بارگیری اطلاعات مربوط به وضعیت هوا ...", "info");
  setLoading(true);

  try {
    const data = await getJson(url);
    hideMessage();
    showCurrent(city, data.current);
    showForecast(data.daily);
  
    // replacing former data of city with new instance
      saveCache(key, data);
  } catch (error) {
    showMessage(error.message, "error");
  } finally {
    setLoading(false);
  }
}

//filling current weather super card
function showCurrent(city, current) {

  const info = getWeatherInfo(current.weather_code);
  document.getElementById("current-city").textContent = [city.name, city.country].filter(Boolean).join("، ");
  document.getElementById("current-text").textContent = info.text;
  document.getElementById("current-icon").textContent = info.icon;
  document.getElementById("current-temp").textContent = formatTemperature(current.temperature_2m);
  document.getElementById("current-feels").textContent = formatTemperature(current.apparent_temperature);
  document.getElementById("current-humidity").textContent = toPersianNumber(current.relative_humidity_2m) + "٪";
  document.getElementById("current-wind").textContent = toPersianNumber(current.wind_speed_10m) + " کیلومتر بر ساعت";
 
  //checking .night sudo class for city
  if (current.is_day === 1) {
      currentCard.classList.remove("night");
    } else {
      currentCard.classList.add("night");
    }

    currentCard.classList.remove("hidden");
}

  //persian week days
function getDayName(dateText) {
  //transferring local data to tehran date
   return new Date(dateText + "T00:00").toLocaleDateString("fa-IR", { weekday: "long" });
}

  //buiding array of weekly small cards 
function showForecast(daily) {
  forecastList.innerHTML = "";

  for (let i = 0; i < daily.time.length; i++) {
    const info = getWeatherInfo(daily.weather_code[i]);
    const rain = daily.precipitation_probability_max[i];
     
    //writing "today" instead of day-name for first member of array
    const dayName = i === 0 ? "امروز" : getDayName(daily.time[i]);

    const card = document.createElement("div");
    card.className = i === 0 ? "day-card today" : "day-card";
    card.innerHTML = `
      <span class="day-name">${dayName}</span>
      <span class="day-icon" title="${info.text}">${info.icon}</span>
      <span class="day-text">${info.text}</span>
      <span class="day-temps">
        <span class="day-max" title="بیشترین دما">${formatTemperature(daily.temperature_2m_max[i])}</span>
        <span class="day-min" title="کمترین دما">${formatTemperature(daily.temperature_2m_min[i])}</span>
      </span>
      <span class="day-rain" title="احتمال بارش">💧 ${rain === null ? "-" : toPersianNumber(rain) + "٪"}</span>
    `;
    forecastList.appendChild(card);
  }

  forecastSection.classList.remove("hidden");
}

//sending form with enter or button,preventing from multiple requests from user
searchForm.addEventListener("submit", function (event) {
  event.preventDefault();

//keep everything going on when busy on former request
if (searchButton.disabled) {
    return;
}

const cityName = cityInput.value.trim();

//if search bar is empty,no request would be sent
if (cityName === "") {
    hideResults();
    showMessage("کاربر عزیز!این کارد نمی تواند خالی باشد.برای شروع نام یک شهر را وارد کنید.", "error");
    return;
  }

  searchCity(cityName);
});



