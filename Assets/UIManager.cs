using System.Collections;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UI;
using System.IO;
using System.Linq;
using System.Diagnostics;

public class UIManager : MonoBehaviour {

	public GameObject model;
	public Text output;
	public Text input;
	private string componentNames;
	public GameObject resultPrefab;
	public GameObject resultContainer;
	public GameObject detailsPrefab;
	public GameObject editButton;
	public GameObject detailsContainer;
	private GeometryManager geom;

	FileReader reader;

	// Use this for initialization
	void Start () {

		reader = new FileReader ();
		geom = model.GetComponent<GeometryManager>();

	}

	// Update is called once per frame
	void Update () {
		
	}

	public void Output() {
		
		Search (input.text,"FAMILY");

	}

	public void Clear(GameObject container) {
		
		foreach (Transform child in container.transform) {
			GameObject.Destroy(child.gameObject);
		}

	}


	void ShowDetails(Dictionary<string,string> detailsDict)
	{
		Clear (detailsContainer);

		string msg = "";
		foreach (var key in detailsDict.Keys) {
			msg += key + ":" + detailsDict[key] + ",";

			GameObject details = Instantiate (detailsPrefab);
			details.transform.SetParent (detailsContainer.transform);

			Transform child = details.transform.Find ("Key");
			Text t = child.GetComponent<Text> ();

			t.text = key;

			child = details.transform.Find ("Value");
			t = child.GetComponent<Text> ();

			t.text = detailsDict[key];
		}

		GameObject button = Instantiate (editButton);
		button.transform.SetParent (detailsContainer.transform);

		Button tempButton = button.GetComponent<Button>();
		tempButton.onClick.AddListener(() => reload(detailsDict));

		geom.Search (detailsDict ["ID"]);

		//Debug.Log (msg);

	}

	void reload(Dictionary<string,string> detailsDict){

		string ID = detailsDict ["ID"];

		reader = new FileReader ();

		Search (detailsDict ["FAMILY"], "FAMILY");

		detailsDict = GetDictionaryByID (ID);

		ShowDetails (detailsDict);

	}

	Dictionary<string,string> GetDictionaryByID(string ID){

		foreach (Dictionary<string,string> dict in reader.dictionaryList) {
			if (ID == dict["ID"]) {
				return dict;
			} 
		}

		return null;

	}

	void editDetails(Dictionary<string,string> detailsDict){

		Process process = new Process ();
		process.StartInfo.WindowStyle = ProcessWindowStyle.Normal;
		process.StartInfo.CreateNoWindow = false;
		process.StartInfo.UseShellExecute = false;
		Process.Start (@"C:\SpliceDemo\DataEditor.exe");

	}

	public void ClearSearch() {
		
		Clear (resultContainer);

	}

	void Search(string searchTerm, string filterTerm){

		//var matchingValues = reader.keywordList.Where(stringToCheck => stringToCheck.ToLower().Contains (searchTerm.ToLower()));

		Clear (resultContainer);
		Clear (detailsContainer);

		//shrink the results container
		RectTransform rt = resultContainer.GetComponent<RectTransform> ();
		rt.sizeDelta = new Vector2 (rt.sizeDelta.x, 0);

		var stringToCheck = "";
		foreach (var dict in reader.dictionaryList) {

			if (dict.ContainsKey(filterTerm)) {
				stringToCheck = dict [filterTerm];
			} else {
				continue;
			}

			if (stringToCheck.ToLower().Contains(searchTerm.ToLower ())) {
				GameObject result = Instantiate (resultPrefab);
				result.transform.SetParent (resultContainer.transform);

				Button tempButton = result.GetComponent<Button>();
				tempButton.onClick.AddListener(() => ShowDetails(dict));

				Transform child = result.transform.Find ("Text");
				Text t = child.GetComponent<Text> ();

				//Debug.Log (t.text);

				t.text = stringToCheck;

				child = result.transform.Find ("Description");
				t = child.GetComponent<Text>();

				if (dict.ContainsKey ("LEVEL")) {
					t.text = dict ["LEVEL"];
				} else {
					t.text = "No Associated Level";
				}

				//Grow the container to hold all results
				rt = resultContainer.GetComponent<RectTransform> ();
				float sdx = rt.sizeDelta.x;
				float sdy = rt.sizeDelta.y + 50;
				rt.sizeDelta = new Vector2 (sdx, sdy);
			}

		}

		if (rt.sizeDelta.y == 0) {
			GameObject result = Instantiate (resultPrefab);
			result.transform.SetParent (resultContainer.transform);

			Button tempButton = result.GetComponent<Button>();
			int tempInt = 1;

			tempButton.onClick.AddListener(() => Clear(resultContainer));

			Transform child = result.transform.Find ("Text");
			Text t = child.GetComponent<Text> ();

			//Debug.Log (t.text);

			t.text = "No families found";

			child = result.transform.Find ("Description");
			t = child.GetComponent<Text>();

			t.text = "Click to clear";
		}

	}

}

public class FileReader {

	public string parameterText { get; set; }
	public string[] parameterLines { get; set; }
	public List<Dictionary<string,string>> dictionaryList { get; set; }
	public List<string> keywordList { get; set; }

	public FileReader (){
		parameterText = File.ReadAllText (@"c:\SpliceDemo\SpliceTester.txt");
		dictionaryList = new List<Dictionary<string,string>>();
		keywordList = new List<string> ();
		GetParameterLines ();
	}

	private void GetParameterLines(){

		parameterLines = parameterText.Split ('\n');
		foreach (string line in parameterLines) {
			//Debug.Log (line);
			dictionaryList.Add( GetDictionaryFromInstance (line) );
		}

	}

	private Dictionary<string,string> GetDictionaryFromInstance(string instanceLine){

		string[] arrLine = instanceLine.Split (',');
		Dictionary<string,string> parameterDictionary = new Dictionary<string,string> ();
		foreach (string pair in arrLine) {
			var keyValuePair = pair.Split (':');
			if (keyValuePair.Length > 1) {
				parameterDictionary.Add (keyValuePair [0], keyValuePair [1]);
				if (keyValuePair [0] == "FAMILY") {
					keywordList.Add (keyValuePair [1]);
					//Debug.Log (keyValuePair [1]);
				}
			}
		}

		return parameterDictionary;
	}

}